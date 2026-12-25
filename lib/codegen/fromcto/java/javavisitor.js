/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

'use strict';

const EmptyPlugin = require('./emptyplugin');
const ModelUtil = require('@accordproject/concerto-core').ModelUtil;
const util = require('util');

// Reserved words and literals that can't be used as Java identifiers.
// https://docs.oracle.com/javase/specs/jls/se21/html/jls-3.html#jls-3.9
const reservedKeywords = ['_','abstract','assert','boolean','break','byte','case','catch','char','class','const',
    'continue','default','do','double','else','enum','extends','false','final','finally','float','for','goto','if',
    'implements','import','instanceof','int','interface','long','native','new','null','package','private','protected',
    'public','return','short','static','strictfp','super','switch','synchronized','this','throw','throws','transient',
    'true','try','void','volatile','while'];

/**
 * Convert the contents of a ModelManager to Java code.
 * Set a fileWriter property (instance of FileWriter) on the parameters
 * object to control where the generated code is written to disk.
 *
 * @private
 * @class
 * @memberof module:concerto-codegen
 */
class JavaVisitor {
    /**
     * Create the JavaVisitor.
     */
    constructor() {
        this.plugin = new EmptyPlugin();
    }

    /**
     * Visitor design pattern
     * @param {Object} thing - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @public
     */
    visit(thing, parameters) {
        if (thing.isModelManager?.()) {
            return this.visitModelManager(thing, parameters);
        } else if (thing.isModelFile?.()) {
            return this.visitModelFile(thing, parameters);
        } else if (thing.isEnum?.()) {
            return this.visitEnumDeclaration(thing, parameters);
        }  else if (thing.isMapDeclaration?.()) {
            return;
        } else if (thing.isClassDeclaration?.()) {
            return this.visitClassDeclaration(thing, parameters);
        } else if (thing.isTypeScalar?.()) {
            return this.visitField(thing.getScalarField(), parameters);
        } else if (thing.isField?.()) {
            return this.visitField(thing, parameters);
        } else if (thing.isRelationship?.()) {
            return this.visitRelationship(thing, parameters);
        } else if (thing.isEnumValue?.()) {
            return this.visitEnumValueDeclaration(thing, parameters);
        } else if (thing.isScalarDeclaration?.()) {
            return;
        } else {
            throw new Error('Unrecognised type: ' + typeof thing + ', value: ' + util.inspect(thing, { showHidden: true, depth: 2 }));
        }
    }

    /**
     * Visitor design pattern
     * @param {ModelManager} modelManager - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitModelManager(modelManager, parameters) {
        modelManager.getModelFiles(true).forEach((modelFile) => {
            modelFile.accept(this, parameters);
        });
        return null;
    }

    /**
     * Visitor design pattern
     * @param {ModelFile} modelFile - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitModelFile(modelFile, parameters) {

        modelFile.getAllDeclarations().forEach((decl) => {
            decl.accept(this, parameters);
        });

        return null;
    }

    /**
     * Write a Java class file header. The class file will be created in
     * a file/folder based on the namespace of the class.
     * @param {ClassDeclaration} clazz - the clazz being visited
     * @param {Object} parameters  - the parameter
     * @private
     */
    startClassFile(clazz, parameters) {
        const { name: namespace } = ModelUtil.parseNamespace(clazz.getNamespace());
        parameters.fileWriter.openFile( namespace.replace(/\./g, '/') + '/' + clazz.getName() + '.java');
        parameters.fileWriter.writeLine(0, '// this code is generated and should not be modified');
        parameters.fileWriter.writeLine(0, 'package ' + namespace + ';');
        parameters.fileWriter.writeLine(0, '');
        this.plugin.addClassImports(clazz, parameters);
    }

    /**
     * Close a Java class file
     * @param {ClassDeclaration} clazz - the clazz being visited
     * @param {Object} parameters  - the parameter
     * @private
     */
    endClassFile(clazz, parameters) {
        parameters.fileWriter.closeFile();
    }


    /**
     * Visitor design pattern
     * @param {EnumDeclaration} enumDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitEnumDeclaration(enumDeclaration, parameters) {

        this.startClassFile(enumDeclaration, parameters);

        parameters.fileWriter.writeLine(0, 'import com.fasterxml.jackson.annotation.*;');
        parameters.fileWriter.writeLine(0, '@JsonIgnoreProperties({"$class"})');
        this.plugin.addEnumAnnotations(enumDeclaration, parameters);
        parameters.fileWriter.writeLine(0, 'public enum ' + enumDeclaration.getName() + ' {' );

        const properties = enumDeclaration.getOwnProperties();
        if (properties.length === 0) {
            parameters.fileWriter.writeLine(1, ';');
        } else {
            properties.forEach((property, index) => {
                const suffix = index < properties.length - 1 ? ',' : ';';
                parameters.fileWriter.writeLine(1, property.getName() + suffix);
            });
        }

        parameters.fileWriter.writeLine(1, '@Override');
        parameters.fileWriter.writeLine(1, 'public String toString() {');
        parameters.fileWriter.writeLine(2, 'return name();');
        parameters.fileWriter.writeLine(1, '}');

        parameters.fileWriter.writeLine(0, '}' );

        this.endClassFile(enumDeclaration, parameters);

        return null;
    }

    /**
     * Visitor design pattern
     * @param {ClassDeclaration} classDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitClassDeclaration(classDeclaration, parameters) {

        this.startClassFile(classDeclaration, parameters);

        const importedTypes = new Set();
        const writeImport = (namespace, typeName) => {
            const { name: javaNamespace } = ModelUtil.parseNamespace(namespace);
            const { name: classNamespace } = ModelUtil.parseNamespace(classDeclaration.getNamespace());
            const imported = `${javaNamespace}.${typeName}`;
            if (!importedTypes.has(imported) && javaNamespace !== classNamespace) {
                parameters.fileWriter.writeLine(0, `import ${imported};` );
                importedTypes.add(imported);
            }
        };

        classDeclaration.getModelFile().getImports().forEach((imported) => {
            if (!this.shouldImportType(classDeclaration.getModelFile(), imported)) {
                return;
            }
            const { name: namespace } = ModelUtil.parseNamespace(ModelUtil.getNamespace(imported));
            const typeName = ModelUtil.getShortName(imported);
            writeImport(namespace, typeName);
        });

        classDeclaration.getOwnProperties().forEach((property) => {
            if (ModelUtil.isMap(property) && property.getModelFile?.()) {
                this.getJavaMapMemberImports(property).forEach(({ namespace, typeName }) => {
                    writeImport(namespace, typeName);
                });
            }
        });

        let hasImportedJavaMap = false;
        classDeclaration.getOwnProperties().forEach(p => {
            if(ModelUtil.isMap(p) && !hasImportedJavaMap) {
                parameters.fileWriter.writeLine(0, 'import java.util.HashMap;');
                parameters.fileWriter.writeLine(0, 'import java.util.Map;');
                hasImportedJavaMap = true;
            }
        });

        parameters.fileWriter.writeLine(0, 'import com.fasterxml.jackson.annotation.*;');
        parameters.fileWriter.writeLine(0, '');

        if(classDeclaration.isConcept()) {
            parameters.fileWriter.writeLine(0, '@JsonTypeInfo(use = JsonTypeInfo.Id.CLASS, property = "$class")');
        }

        if(classDeclaration.isIdentified()) {
            parameters.fileWriter.writeLine(0, '@JsonIgnoreProperties({"id"})');
            parameters.fileWriter.writeLine(0, `@JsonIdentityInfo(generator = ObjectIdGenerators.PropertyGenerator.class, property = "${classDeclaration.getIdentifierFieldName()}")`);
        }

        let isAbstract = '';
        if(classDeclaration.isAbstract() ) {
            isAbstract = 'abstract ';
        }
        else {
            isAbstract = '';
        }

        let superType = '';

        if(classDeclaration.getSuperType()) {
            superType = ' extends ' + ModelUtil.getShortName(classDeclaration.getSuperType());
        }

        this.plugin.addClassAnnotations(classDeclaration, parameters);
        parameters.fileWriter.writeLine(0, 'public ' + isAbstract + 'class ' + classDeclaration.getName() + superType + ' {' );

        if(classDeclaration.isSystemIdentified()) {
            parameters.fileWriter.writeLine(1, `private String $id;
            @JsonProperty("$id")
            public String get$id() {
                return $id;
            }
            @JsonProperty("$id")
            public void set$id(String i) {
                $id = i;
            }`);
        }
        // add the getID abstract type
        if(classDeclaration.getIdentifierFieldName()) {
            const getterName = 'get' + this.capitalizeFirstLetter(this.toJavaIdentifier(classDeclaration.getIdentifierFieldName()));
            parameters.fileWriter.writeLine(1, `
   // the accessor for the identifying field
   public String getID() {
      return this.${getterName}();
   }
`
            );
        }

        // add the properties
        classDeclaration.getOwnProperties().forEach((property) => {
            property.accept(this, Object.assign({}, parameters, {mode: 'field'}));
        });

        // add getters
        classDeclaration.getOwnProperties().forEach((property) => {
            property.accept(this, Object.assign({}, parameters, {mode: 'getter'}));
        });

        // add setters
        classDeclaration.getOwnProperties().forEach((property) => {
            property.accept(this, Object.assign({}, parameters, {mode: 'setter'}));
        });

        // add plugin methods
        this.plugin.addClassMethods(classDeclaration, parameters);

        parameters.fileWriter.writeLine(0, '}' );
        this.endClassFile(classDeclaration, parameters);

        return null;
    }

    /**
     * Visitor design pattern
     * @param {Field} field - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitField(field, parameters) {
        let array = '';

        if(field.isArray()) {
            array = '[]';
        }
        let fieldType = field.getType();
        const isMap = ModelUtil.isMap(field);
        if (isMap) {
            fieldType = this.toJavaMapType(field);
        } else {
            if (!ModelUtil.isPrimitiveType(fieldType)) {
                const modelFile = field.getModelFile();
                if (modelFile?.isImportedType(fieldType)) {
                    fieldType = modelFile.getImportedType(fieldType);
                }
            }
            fieldType = this.toJavaType(fieldType) + array;
        }
        const fieldName = this.toJavaIdentifier(field.getName());
        const getterName = 'get' + this.capitalizeFirstLetter(fieldName);
        const setterName = 'set' + this.capitalizeFirstLetter(fieldName);

        if (parameters.mode) {
            switch (parameters.mode) {
            case 'getter':
                parameters.fileWriter.writeLine(1, 'public ' + fieldType + ' ' + getterName + '() {');
                parameters.fileWriter.writeLine(2, 'return this.' + fieldName + ';');
                parameters.fileWriter.writeLine(1, '}');
                break;
            case 'setter':
                parameters.fileWriter.writeLine(1, 'public void ' + setterName + '(' + fieldType + ' ' + fieldName + ') {');
                parameters.fileWriter.writeLine(2, 'this.' + fieldName + ' = ' + fieldName + ';');
                parameters.fileWriter.writeLine(1, '}');
                break;
            default:
                this.writeJsonProperty(field.getName(), parameters);
                if (isMap) {
                    parameters.fileWriter.writeLine(1, `private ${fieldType} ${fieldName} = new HashMap<>();`);
                } else {
                    parameters.fileWriter.writeLine(1, 'private ' + fieldType + ' ' + fieldName + ';' );
                }
            }
        } else {
            this.writeJsonProperty(field.getName(), parameters);
            parameters.fileWriter.writeLine(1, 'private ' + fieldType + ' ' + fieldName + ';' );
        }
        return null;
    }

    /**
     * Return whether an imported Concerto type should be imported by generated Java.
     * Java code does not emit named types for scalar or map declarations, so importing
     * them produces uncompilable source.
     * @param {ModelFile} modelFile - model file containing the import
     * @param {string} imported - fully qualified imported type name
     * @return {boolean} true if the generated Java class should import the type
     * @private
     */
    shouldImportType(modelFile, imported) {
        const modelManager = modelFile.getModelManager?.();
        const declaration = modelManager?.getType?.(imported);
        return !(declaration?.isScalarDeclaration?.() || declaration?.isMapDeclaration?.());
    }

    /**
     * Convert a Concerto map field to a Java Map type.
     * @param {Field} field - map-typed field
     * @return {string} Java Map type
     * @private
     */
    toJavaMapType(field) {
        const mapDeclaration = field.getModelFile().getType(field.getType());
        const keyType = this.toJavaMapMemberType(mapDeclaration, mapDeclaration.getKey());
        const valueType = this.toJavaMapMemberType(mapDeclaration, mapDeclaration.getValue());
        return `Map<${keyType}, ${valueType}>`;
    }

    /**
     * Convert a map key or value type to Java, unwrapping Concerto scalar aliases.
     * @param {MapDeclaration} mapDeclaration - map declaration
     * @param {Field} member - map key or value declaration
     * @return {string} Java type
     * @private
     */
    toJavaMapMemberType(mapDeclaration, member) {
        let type = member.getType();
        if (!ModelUtil.isPrimitiveType(type)) {
            const declaration = mapDeclaration.getModelFile().getType(type);
            if (declaration?.isScalarDeclaration?.()) {
                type = declaration.getType();
            }
        }
        return this.toJavaType(type);
    }

    /**
     * Return imports required by non-scalar map key or value member types.
     * @param {Field} field - map-typed field
     * @return {object[]} namespace/typeName pairs to import
     * @private
     */
    getJavaMapMemberImports(field) {
        const mapDeclaration = field.getModelFile().getType(field.getType());
        return [mapDeclaration.getKey(), mapDeclaration.getValue()]
            .map((member) => {
                const type = member.getType();
                if (ModelUtil.isPrimitiveType(type)) {
                    return null;
                }

                const declaration = mapDeclaration.getModelFile().getType(type);
                if (declaration?.isScalarDeclaration?.() || declaration?.isMapDeclaration?.()) {
                    return null;
                }

                return {
                    namespace: mapDeclaration.getModelFile().getNamespace(),
                    typeName: type
                };
            })
            .filter(Boolean);
    }

    /**
     * Visitor design pattern
     * @param {EnumValueDeclaration} enumValueDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitEnumValueDeclaration(enumValueDeclaration, parameters) {
        parameters.fileWriter.writeLine(1, enumValueDeclaration.getName() + ',' );
        return null;
    }

    /**
     * Visitor design pattern
     * @param {Relationship} relationship - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitRelationship(relationship, parameters) {
        let array = '';

        if(relationship.isArray()) {
            array = '[]';
        }

        const relationshipType = this.toJavaType(relationship.getType()) + array;

        const relationshipName = this.toJavaIdentifier(relationship.getName());
        const getterName = 'get' + this.capitalizeFirstLetter(relationshipName);
        const setterName = 'set' + this.capitalizeFirstLetter(relationshipName);

        if (parameters.mode) {
            switch (parameters.mode) {
            case 'getter':
                parameters.fileWriter.writeLine(1, 'public ' + relationshipType + ' ' + getterName + '() {');
                parameters.fileWriter.writeLine(2, 'return this.' + relationshipName + ';');
                parameters.fileWriter.writeLine(1, '}');
                break;
            case 'setter':
                parameters.fileWriter.writeLine(1, 'public void ' + setterName + '(' + relationshipType + ' ' + relationshipName + ') {');
                parameters.fileWriter.writeLine(2, 'this.' + relationshipName + ' = ' + relationshipName + ';');
                parameters.fileWriter.writeLine(1, '}');
                break;
            default:
                this.writeJsonProperty(relationship.getName(), parameters);
                parameters.fileWriter.writeLine(1, 'private ' + relationshipType + ' ' + relationshipName + ';' );
            }
        } else {
            this.writeJsonProperty(relationship.getName(), parameters);
            parameters.fileWriter.writeLine(1, 'private ' + relationshipType + ' ' + relationshipName + ';' );
        }
        return null;
    }

    /**
     * Converts a Concerto property name to a Java identifier. Names matching Java
     * reserved words, such as class or default, are prefixed with "_".
     * @param {string} name - the Concerto property name
     * @return {string} the Java identifier
     * @private
     */
    toJavaIdentifier(name) {
        // "Class" isn't reserved, but its getter would be getClass(), which is final on Object.
        if (reservedKeywords.includes(name) || name === 'Class') {
            return '_' + name;
        }
        return name;
    }

    /**
     * Write a @JsonProperty annotation for a property whose Java identifier differs
     * from its Concerto name, so that the name used in JSON doesn't change.
     * @param {string} name - the Concerto property name
     * @param {Object} parameters  - the parameter
     * @private
     */
    writeJsonProperty(name, parameters) {
        if (this.toJavaIdentifier(name) !== name) {
            parameters.fileWriter.writeLine(1, `@JsonProperty("${name}")`);
        }
    }

    /**
     * Converts a Concerto type to a Java type. Primitive types are converted
     * everything else is passed through unchanged.
     * @param {string} type  - the concerto type
     * @return {string} the corresponding type in Java
     * @private
     */
    toJavaType(type) {
        switch(type) {
        case 'DateTime':
            return 'java.util.Date';
        case 'Boolean':
            return 'boolean';
        case 'String':
            return 'String';
        case 'Double':
            return 'double';
        case 'Long':
            return 'long';
        case 'Integer':
            return 'int';
        default:
            return type;
        }
    }

    /**
     * Capitalize the first letter of a string
     * @param {string} s - the input string
     * @return {string} the same string with first letter capitalized
     * @private
     */
    capitalizeFirstLetter(s) {
        return s.charAt(0).toUpperCase() + s.slice(1);
    }
}

module.exports = JavaVisitor;
