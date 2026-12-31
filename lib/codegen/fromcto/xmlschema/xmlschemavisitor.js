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

const ModelUtil = require('@accordproject/concerto-core').ModelUtil;

/**
 * Convert the contents of a ModelManager
 * to an XML Schema.
 * Set a fileWriter property (instance of FileWriter) on the parameters
 * object to control where the generated code is written to disk.
 *
 * @private
 * @class
 * @memberof module:concerto-codegen
 */
class XmlSchemaVisitor {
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
        } else if (thing.isClassDeclaration?.()) {
            return this.visitClassDeclaration(thing, parameters);
        } else if (thing.isMapDeclaration?.()) {
            return this.visitMapDeclaration(thing, parameters);
        } else if (thing.isTypeScalar?.()) {
            // the scalar field does not carry the optional modifier of the property
            return this.visitField(thing.getScalarField(), parameters, thing.isOptional());
        } else if (thing.isField?.()) {
            return this.visitField(thing, parameters);
        } else if (thing.isRelationship?.()) {
            return this.visitRelationship(thing, parameters);
        } else if (thing.isEnumValue?.()) {
            return this.visitEnumValueDeclaration(thing, parameters);
        } else if (thing.isScalarDeclaration?.()) {
            return;
        } else {
            throw new Error('Unrecognised ' + JSON.stringify(thing) );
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
        modelManager.getModelFiles(true).forEach((decl) => {
            decl.accept(this, parameters);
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
        const { name: namespace } = ModelUtil.parseNamespace(modelFile.getNamespace());

        parameters.fileWriter.openFile(`${modelFile.getNamespace()}.xsd`);
        parameters.fileWriter.writeLine(0, '<?xml version="1.0"?>');
        parameters.fileWriter.writeLine(0, `<xs:schema xmlns:${this.toXsPrefix(namespace)}="${namespace}" targetNamespace="${namespace}" elementFormDefault="qualified" xmlns:xs="http://www.w3.org/2001/XMLSchema" `);

        const importedNamespaces = [];
        for(let importedType of modelFile.getImports()) {
            const clazz = modelFile.getModelManager().getType(importedType);
            const { name: namespace } = ModelUtil.parseNamespace(clazz.getNamespace());
            if(importedNamespaces.indexOf(namespace) === -1){
                importedNamespaces.push(namespace);
                parameters.fileWriter.writeLine(0, `xmlns:${this.toXsPrefix(namespace)}="${namespace}"`);
            }
        }
        parameters.fileWriter.writeLine(0, '>');

        // import the system namespace and then any explicitly required namespaces
        const importedNamespaces2 = [];
        // prevent namespaces being imported multiple times
        for(let importedType of modelFile.getImports()) {
            const clazz = modelFile.getModelManager().getType(importedType);
            const { name: namespace } = ModelUtil.parseNamespace(clazz.getNamespace());
            if(importedNamespaces2.indexOf(namespace) === -1){
                importedNamespaces2.push(namespace);
                parameters.fileWriter.writeLine(0, `<xs:import namespace="${namespace}" schemaLocation="${clazz.getNamespace()}.xsd"/>`);
            }
        }

        modelFile.getAllDeclarations().forEach((decl) => {
            decl.accept(this, parameters);
        });

        parameters.fileWriter.writeLine(0, '</xs:schema>');
        parameters.fileWriter.closeFile();

        return null;
    }

    /**
     * Visitor design pattern
     * @param {ClassDeclaration} classDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitEnumDeclaration(classDeclaration, parameters) {

        // if the enumeration has a super type we have
        // to create a synthetic type with our own properties
        // and then union them with the super type
        // https://www.ibm.com/developerworks/library/x-extenum/index.html
        let typeName = this.toXsName(classDeclaration.getName());

        parameters.fileWriter.writeLine(0, `<xs:simpleType name="${typeName}">` );
        parameters.fileWriter.writeLine(1, '<xs:restriction base="xs:string">' );

        classDeclaration.getOwnProperties().forEach((property) => {
            property.accept(this, parameters);
        });

        parameters.fileWriter.writeLine(1, '</xs:restriction>' );
        parameters.fileWriter.writeLine(0, '</xs:simpleType>' );

        // declare the element
        const { name: namespace } = ModelUtil.parseNamespace(classDeclaration.getNamespace());
        parameters.fileWriter.writeLine(0, `<xs:element name="${typeName}" type="${this.toXsPrefix(namespace)}:${typeName}"/>` );

        return null;
    }

    /**
     * Visitor design pattern
     * @param {MapDeclaration} mapDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitMapDeclaration(mapDeclaration, parameters) {

        const key   = this.toXsType(mapDeclaration.getKey().getType(), mapDeclaration);
        const value = this.toXsType(mapDeclaration.getValue().getType(), mapDeclaration);

        const { name: namespace } = ModelUtil.parseNamespace(mapDeclaration.getNamespace());
        const mapName = this.toXsName(mapDeclaration.getName());

        // write the type representing the MapDeclaration, so that fields can refer to it
        parameters.fileWriter.writeLine(0, `<xs:complexType name="${mapName}">` );
        parameters.fileWriter.writeLine(1, '<xs:sequence>');
        parameters.fileWriter.writeLine(2, `<xs:element name="entry" type="${this.toXsPrefix(namespace)}:${mapName}EntryType" minOccurs="0" maxOccurs="unbounded"/>`);
        parameters.fileWriter.writeLine(1, '</xs:sequence>');
        parameters.fileWriter.writeLine(0, '</xs:complexType>');

        // declare the element
        parameters.fileWriter.writeLine(0, `<xs:element name="${mapName}" type="${this.toXsPrefix(namespace)}:${mapName}"/>` );

        // write the Entry type reprenting the schema of the MapDeclaration
        parameters.fileWriter.writeLine(0, `<xs:complexType name="${mapName}EntryType">` );
        parameters.fileWriter.writeLine(1, '<xs:sequence>');
        parameters.fileWriter.writeLine(2, `<xs:element name="key" type="${key}"/>`);
        parameters.fileWriter.writeLine(2, `<xs:element name="value" type="${value}"/>`);
        parameters.fileWriter.writeLine(1, '</xs:sequence>');
        parameters.fileWriter.writeLine(0, '</xs:complexType>');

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

        const className = this.toXsName(classDeclaration.getName());
        parameters.fileWriter.writeLine(0, `<xs:complexType name="${className}">` );

        if(classDeclaration.getSuperType()) {
            const superClass = classDeclaration.getModelFile().getModelManager().getType(classDeclaration.getSuperType());
            const { name: namespace } = ModelUtil.parseNamespace(superClass.getNamespace());
            parameters.fileWriter.writeLine(1, '<xs:complexContent>');
            parameters.fileWriter.writeLine(1, `<xs:extension base="${this.toXsPrefix(namespace)}:${this.toXsName(superClass.getName())}">` );
        }

        parameters.fileWriter.writeLine(1, '<xs:sequence>');

        classDeclaration.getOwnProperties().forEach((property) => {
            property.accept(this, parameters);
        });

        parameters.fileWriter.writeLine(1, '</xs:sequence>');

        if(classDeclaration.getSuperType()) {
            parameters.fileWriter.writeLine(1, '</xs:extension>');
            parameters.fileWriter.writeLine(1, '</xs:complexContent>');
        }

        parameters.fileWriter.writeLine(0, '</xs:complexType>' );

        // declare the element
        const { name: namespace } = ModelUtil.parseNamespace(classDeclaration.getNamespace());
        parameters.fileWriter.writeLine(0, `<xs:element name="${className}" type="${this.toXsPrefix(namespace)}:${className}"/>` );

        return null;
    }

    /**
     * Visitor design pattern
     * @param {Field} field - the object being visited
     * @param {Object} parameters  - the parameter
     * @param {boolean} [isOptional] - whether the property is optional, defaults to field.isOptional()
     * @return {Object} the result of visiting or null
     * @private
     */
    visitField(field, parameters, isOptional = field.isOptional()) {
        const sizeValidator = field.getSizeValidator?.();
        if (!field.isArray() && sizeValidator && ModelUtil.isMap?.(field)) {
            let minOccurs = '0';
            let maxOccurs = 'unbounded';
            if (sizeValidator.getMinSize() !== null) {
                minOccurs = String(sizeValidator.getMinSize());
            }
            if (sizeValidator.getMaxSize() !== null) {
                maxOccurs = String(sizeValidator.getMaxSize());
            }
            const mapType = this.toXsType(field.getFullyQualifiedTypeName());
            parameters.fileWriter.writeLine(2, `<xs:element name="${this.toXsName(field.getName())}"${this.toOccurs(field, isOptional)}>`);
            parameters.fileWriter.writeLine(3, '<xs:complexType>');
            parameters.fileWriter.writeLine(4, '<xs:sequence>');
            parameters.fileWriter.writeLine(5, `<xs:element name="entry" type="${mapType}EntryType" minOccurs="${minOccurs}" maxOccurs="${maxOccurs}"/>`);
            parameters.fileWriter.writeLine(4, '</xs:sequence>');
            parameters.fileWriter.writeLine(3, '</xs:complexType>');
            parameters.fileWriter.writeLine(2, '</xs:element>');
            return null;
        }

        parameters.fileWriter.writeLine(2, `<xs:element name="${this.toXsName(field.getName())}" type="${this.toXsType(field.getFullyQualifiedTypeName())}"${this.toOccurs(field, isOptional)}/>`);

        return null;
    }

    /**
     * Visitor design pattern
     * @param {EnumValueDeclaration} enumValueDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitEnumValueDeclaration(enumValueDeclaration, parameters) {
        parameters.fileWriter.writeLine(2, `<xs:enumeration value="${this.toXsName(enumValueDeclaration.getName())}"/>`);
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
        parameters.fileWriter.writeLine(2, `<xs:element name="${this.toXsName(relationship.getName())}" type="${this.toXsType(relationship.getFullyQualifiedTypeName())}"${this.toOccurs(relationship, relationship.isOptional())}/>`);
        return null;
    }

    /**
     * Returns the minOccurs and maxOccurs attributes for the element of a property.
     * Optional properties may be omitted, so they always have minOccurs="0".
     * @param {Property} property - the field or relationship
     * @param {boolean} isOptional - whether the property is optional
     * @returns {string} the occurrence attributes, or an empty string to use the XSD defaults
     * @private
     */
    toOccurs(property, isOptional) {
        if (!property.isArray()) {
            return isOptional ? ' minOccurs="0"' : '';
        }

        let minOccurs = '0';
        let maxOccurs = 'unbounded';
        const sizeValidator = property.getSizeValidator?.();
        if (sizeValidator) {
            if (!isOptional && sizeValidator.getMinSize() !== null) {
                minOccurs = String(sizeValidator.getMinSize());
            }
            if (sizeValidator.getMaxSize() !== null) {
                maxOccurs = String(sizeValidator.getMaxSize());
            }
        }
        return ` minOccurs="${minOccurs}" maxOccurs="${maxOccurs}"`;
    }

    /**
     * The names of elements in XSD must conform to https://www.w3.org/TR/REC-xml/#NT-Name
     * For example, you cannot use a $ in an NCName.
     * @param {string} name the name to convert to a valid NCName
     * @returns {string} a valid XSD NCName
     */
    toXsName(name) {
        return name.replace(/\$/g, '_');
    }

    /**
     * @param {string} namespace - unversioned Concerto namespace
     * @returns {string} a prefix distinct from reserved XML and schema prefixes
     * @private
     */
    toXsPrefix(namespace) {
        // Hyphens are valid in XML prefixes but cannot occur in Concerto identifiers.
        return namespace === 'xs' || /^xml/i.test(namespace) || namespace.includes('$')
            ? `ns-${namespace.replace(/\$/g, '-')}` : namespace;
    }

    /**
     * Converts a Concerto type to a XML Schema type. Primitive types are converted
     * everything else is passed through unchanged.
     * @param {string} type  - the fully qualified concerto type name
     * @param {MapDeclaration} [mapDeclaration]  - the MapDeclaration used to resolve a type that is not fully qualified
     * @return {string} the corresponding type in XML Schema
     * @private
     */
    toXsType(type, mapDeclaration) {
        switch(type) {
        case 'DateTime':
            return 'xs:dateTime';
        case 'Boolean':
            return 'xs:boolean';
        case 'String':
            return 'xs:string';
        case 'Double':
            return 'xs:double';
        case 'Long':
            return 'xs:long';
        case 'Integer':
            return 'xs:integer';
        default:
            if(!ModelUtil.getNamespace(type)) {
                const typeDeclaration = mapDeclaration.getModelFile().getType(type);
                if (typeDeclaration?.isClassDeclaration?.()) {
                    // the type may be imported, so use the namespace that declares it
                    return this.toXsType(typeDeclaration.getFullyQualifiedName());
                } else if (typeDeclaration?.isScalarDeclaration?.()) {
                    return this.toXsType(typeDeclaration.getType());
                }
            }
            return `${this.toXsPrefix(ModelUtil.parseNamespace(ModelUtil.getNamespace(type)).name)}:${this.toXsName(ModelUtil.getShortName(type))}`;
        }
    }
}

module.exports = XmlSchemaVisitor;
