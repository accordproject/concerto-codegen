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

const util = require('util');
const ModelUtil = require('@accordproject/concerto-core').ModelUtil;

/**
 * Convert the contents of a ModelManager to Avro IDL code.
 * All generated code is placed into the 'Protocol' protocol. Set a
 * fileWriter property (instance of FileWriter) on the parameters
 * object to control where the generated code is written to disk.
 *
 * @private
 * @class
 * @memberof module:concerto-codegen
 */
class AvroVisitor {
    /**
     * Visitor design pattern
     * @param {Object} thing - the object being visited
     * @param {Object} parameters  - the parameter
     * @param {string} [parameters.avroProtocolName] - name of the Avro protocol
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
        }  else if (thing.isMapDeclaration?.()) {
            return;
        } else if (thing.isTypeScalar?.()) {
            // the scalar field does not carry the optional modifier of the property
            return this.visitField(thing.getScalarField(), parameters, thing.isOptional());
        } else if (thing.isField?.()) {
            return this.visitField(thing, parameters);
        } else if (thing.isRelationship?.()) {
            return this.visitRelationship(thing, parameters);
        } else if (thing.isEnumValue?.()) {
            return this.visitEnumValueDeclaration(thing, parameters);
        } else {
            throw new Error(
                'Unrecognised type: ' +
                    typeof thing +
                    ', value: ' +
                    util.inspect(thing, {
                        showHidden: true,
                        depth: 2,
                    })
            );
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
        parameters.fileWriter.openFile(modelFile.getNamespace() + '.avdl');

        parameters.fileWriter.writeLine(
            0,
            `@namespace("${ModelUtil.parseNamespace(modelFile.getNamespace()).name}")`
        );
        const protocolName = parameters?.avroProtocolName ?? 'MyProtocol';
        parameters.fileWriter.writeLine(0, `protocol ${protocolName} {\n`);

        modelFile.getImports().map(importString => ModelUtil.getNamespace(importString)).filter(namespace => namespace !== modelFile.getNamespace()) // Skip own namespace.
            .filter((v, i, a) => a.indexOf(v) === i) // Remove any duplicates from direct imports
            .forEach(namespace => {
                parameters.fileWriter.writeLine(1, `import idl "${namespace}.avdl";`);
            });

        parameters.fileWriter.writeLine(1, '');

        modelFile
            .getAllDeclarations()
            .filter((declaration) => !declaration.isScalarDeclaration?.())
            .forEach((decl) => {
                decl.accept(this, parameters);
            });

        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.closeFile();

        return null;
    }

    /**
     * Visitor design pattern
     * @param {EnumDeclaration} enumDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitEnumDeclaration(enumDeclaration, parameters) {
        parameters.fileWriter.writeLine(
            1,
            'enum ' + this.toAvroName(enumDeclaration.getName()) + ' {'
        );

        enumDeclaration.getOwnProperties().forEach((property,index) => {
            parameters.last = enumDeclaration.getOwnProperties().length === index+1;
            property.accept(this, parameters);
        });

        parameters.fileWriter.writeLine(1, '}\n');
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
        parameters.fileWriter.writeLine(
            1,
            `record ${this.toAvroName(classDeclaration.getName())} {`
        );
        classDeclaration.getProperties().forEach((property) => {
            if(property.getName() !== '$identifier' || classDeclaration.isSystemIdentified()) {
                property.accept(this, parameters);
            }
        });
        parameters.fileWriter.writeLine(1, '}\n');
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
        let avroType = this.toAvroType(ModelUtil.removeNamespaceVersionFromFullyQualifiedName(field.getFullyQualifiedTypeName()));

        if (field.isArray()) {
            avroType = `array<${avroType}>`;
        }

        if (isOptional) {
            avroType = `union { null, ${avroType} }`;
        }

        if (ModelUtil.isMap(field)) {
            const mapDeclaration = field.getModelFile().getType(field.getType());
            let mapValueType = mapDeclaration.getValue().getType();

            if (ModelUtil.isScalar(mapDeclaration.getValue())) {
                const scalarDeclaration = mapDeclaration.getModelFile().getType(mapValueType);
                mapValueType = scalarDeclaration.getType();
            }

            const avroValueType = this.toAvroType(ModelUtil.removeNamespaceVersionFromFullyQualifiedName(mapDeclaration.getModelFile().getFullyQualifiedTypeName(mapValueType)));

            parameters.fileWriter.writeLine(2, `map<${avroValueType}> ${this.toAvroName(field.getName())};`); // key is always inferred to be string.

            return null;
        }

        const fieldName = this.toAvroName(field.getName());

        /**
         * Note that this normalizes DateTime to be micros since unix epoch UTC
         * and stores the value inside a long
         */
        if(field.getType() === 'DateTime') {
            parameters.fileWriter.writeLine(2, '@logicalType("timestamp-micros")');
        }
        parameters.fileWriter.writeLine(2, `${avroType} ${fieldName};`);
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
        const name = this.toAvroName(enumValueDeclaration.getName());
        parameters.fileWriter.writeLine(2, `${name}${parameters.last ? '' : ','}`);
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
        let avroType = 'string';

        if (relationship.isArray()) {
            avroType = `array<${avroType}>`;
        }

        if (relationship.isOptional()) {
            avroType = `union { null, ${avroType} }`;
        }

        parameters.fileWriter.writeLine(
            2,
            `${avroType} ${this.toAvroName(relationship.getName())};`
        );
        return null;
    }

    /**
     * Converts a Concerto type to an Avro type. Primitive types are converted
     * everything else is passed through unchanged.
     * @param {string} type  - the concerto type
     * @return {string} the corresponding type in Avro
     * @private
     */
    toAvroType(type) {
        switch (type) {
        case 'DateTime':
            return 'long';
        case 'Boolean':
            return 'boolean';
        case 'String':
            return 'string';
        case 'Double':
            return 'double';
        case 'Long':
            return 'long';
        case 'Integer':
            return 'int';
        default: {
            return this.toAvroName(type);
        }
        }
    }

    /**
     * Escapes characters in a Concerto name to make them legal in Avro
     * @param {string} name Concerto name
     * @returns {string} a Avro legal name
     */
    toAvroName(name) {
        // $ is unfortunately a restricted character in Avro!
        return name.replace(/\$/g, '_');
    }
}

module.exports = AvroVisitor;
