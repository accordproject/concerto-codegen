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
const { throwUnrecognizedType } = require('../../../common/util');

// Rust keywords
const keywords = [
    'abstract',
    'as',
    'async',
    'await',
    'become',
    'box',
    'break',
    'const',
    'continue',
    'crate',
    'do',
    'dyn',
    'else',
    'enum',
    'extern',
    'false',
    'final',
    'fn',
    'for',
    'if',
    'impl',
    'in',
    'let',
    'loop',
    'macro',
    'match',
    'mod',
    'move',
    'mut',
    'override',
    'priv',
    'pub',
    'ref',
    'return',
    'self',
    'static',
    'struct',
    'super',
    'trait',
    'true',
    'try',
    'type',
    'typeof',
    'unsafe',
    'unsized',
    'use',
    'virtual',
    'where',
    'while',
    'yield',
];

// Valid characters for Rust names.
const validChars =
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_';

/**
 * Convert the contents of a ModelManager to Rust code.
 * All generated modules are referenced from the 'lib' package
 * with all generated modules in the same file system folder.
 *
 * Set `enableExtensionData` to `true` to add a `#[serde(flatten)]`
 * `extension_data` field of type `serde_json::Map<String, serde_json::Value>`
 * to every generated struct. JSON properties that the struct does not declare
 * (for example the fields of a subclass, or fields added by a newer version of
 * the model) are collected in it when deserializing and written back when
 * serializing, so they survive a round trip. They are written in a stable
 * order: sorted by name, or in their original order when serde_json's
 * `preserve_order` feature is enabled. The generated code then depends on the
 * `serde_json` crate. The option defaults to `false`.
 *
 * @private
 * @class
 * @memberof module:concerto-codegen
 */
class RustVisitor {
    /**
     * Convert a string to a valid Rust identifier name in snake_case
     * @param {String} input - the input string to convert
     * @return {String} - a valid Rust identifier in snake_case
     * @private
     */
    toValidRustName(input) {
        if (!input || input.length === 0) {
            return input;
        }

        // Replace any invalid characters with an underscore.
        let result = Array.from(input, (c) =>
            validChars.includes(c) ? c : '_'
        ).join('');

        // Convert to snake_case with proper handling of acronyms and consecutive uppercase letters
        result = this.toSnakeCase(result);

        // Add an underscore to the beginning if the first character is invalid (digit)
        if (result.length > 0 && /^[0-9]/.test(result)) {
            result = `_${result}`;
        }

        // Handle Rust keywords by appending underscore
        while (keywords.includes(result)) {
            result += '_';
        }

        return result;
    }

    /**
     * Convert a string to snake_case with proper handling of acronyms and consecutive uppercase letters
     * @param {String} input - the input string
     * @return {String} - the snake_case version
     * @private
     */
    toSnakeCase(input) {
        if (!input || input.length === 0) {
            return input;
        }

        // Handle the conversion step by step:
        // 1. Insert underscores before uppercase letters that follow lowercase letters or digits
        // 2. Insert underscores before the last uppercase letter in a sequence of uppercase letters
        //    when followed by a lowercase letter
        // 3. Convert everything to lowercase

        let result = '';

        for (let i = 0; i < input.length; i++) {
            const current = input[i];
            const prev = i > 0 ? input[i - 1] : null;
            const next = i < input.length - 1 ? input[i + 1] : null;

            // Check if we need to insert an underscore before this character
            let needsUnderscore = false;

            if (current.match(/[A-Z]/)) {
                // Current character is uppercase
                if (prev && prev.match(/[a-z0-9]/)) {
                    // Previous char is lowercase or digit -> insert underscore
                    // Example: "fieldName" -> "field_Name"
                    needsUnderscore = true;
                } else if (
                    prev &&
                    prev.match(/[A-Z]/) &&
                    next &&
                    next.match(/[a-z]/)
                ) {
                    // Previous char is uppercase, next is lowercase -> insert underscore
                    // Example: "XMLHttp" -> "XML_Http" (before the H)
                    needsUnderscore = true;
                }
            }

            if (needsUnderscore && result.length > 0) {
                result += '_';
            }

            result += current.toLowerCase();
        }

        return result;
    }

    /**
     * Visitor design pattern
     * @param {Object} thing - the object being visited
     * @param {Object} parameters - the parameter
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
            return this.visitField(thing.getScalarField(), parameters);
        } else if (thing.isField?.()) {
            return this.visitField(thing, parameters);
        } else if (thing.isRelationship?.()) {
            return this.visitRelationshipDeclaration(thing, parameters);
        } else if (thing.isEnumValue?.()) {
            return this.visitEnumValueDeclaration(thing, parameters);
        } else if (thing.isScalarDeclaration?.()) {
            return;
        } else {
            throwUnrecognizedType(thing);
        }
    }

    /**
     * Visitor design pattern
     * @param {ModelManager} modelManager - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitModelManager(modelManager, parameters) {
        // Create the 'lib.rs' file containing the module references.
        const fileName = 'mod.rs';
        parameters.fileWriter.openFile(fileName);
        for (const namespace of modelManager.getNamespaces()) {
            const namespaceFileName = this.toValidRustName(namespace);
            parameters.fileWriter.writeLine(0, '#[allow(unused_imports)]');
            parameters.fileWriter.writeLine(0, `pub mod ${namespaceFileName};`);
        }
        parameters.fileWriter.writeLine(0, '#[allow(unused_imports)]');
        parameters.fileWriter.writeLine(0, 'pub mod utils;');
        parameters.fileWriter.closeFile();

        this.addUtilsModelFile(parameters);

        // Create the files for each namespace.
        modelManager.getModelFiles(true).forEach((modelFile) => {
            modelFile.accept(this, parameters);
        });

        return null;
    }

    /**
     * Visitor design pattern
     * @param {ModelFile} modelFile - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitModelFile(modelFile, parameters) {
        const fileName = this.toValidRustName(modelFile.getNamespace());
        parameters.fileWriter.openFile(`${fileName}.rs`);
        parameters.fileWriter.writeLine(
            0,
            'use serde::{ Deserialize, Serialize };'
        );
        parameters.fileWriter.writeLine(0, 'use chrono::{ DateTime, Utc };');
        parameters.fileWriter.writeLine(1, '');

        const relationshipImports = modelFile
            .getAllDeclarations()
            .filter((classDeclaration) => classDeclaration.getProperties?.())
            .map((classDeclaration) =>
                classDeclaration
                    .getProperties()
                    .filter((property) => property.isRelationship?.())
            )
            .flatMap((property) => property)
            .map((property) => property.getFullyQualifiedTypeName?.());

        const imports = [
            ...new Set([...modelFile.getImports(), ...relationshipImports]),
        ];
        imports
            .map((importString) => ModelUtil.getNamespace(importString))
            .filter((namespace) => namespace !== modelFile.getNamespace()) // Skip own namespace.
            .filter((v, i, a) => a.indexOf(v) === i) // Remove any duplicates from direct imports
            .forEach((namespace) => {
                parameters.fileWriter.writeLine(
                    0,
                    `use crate::${this.toValidRustName(namespace)}::*;`
                );
            });

        const hasMapDeclaration = modelFile
            .getAllDeclarations()
            .find((declaration) => declaration.isMapDeclaration?.());

        if (hasMapDeclaration) {
            parameters.fileWriter.writeLine(
                0,
                'use std::collections::HashMap;'
            );
        }

        parameters.fileWriter.writeLine(0, 'use crate::utils::*;');
        parameters.fileWriter.writeLine(1, '');
        modelFile.getAllDeclarations().forEach((declaration) => {
            declaration.accept(this, parameters);
        });
        parameters.fileWriter.closeFile();
        return null;
    }

    /**
     * Visitor design pattern
     * @param {ClassDeclaration} classDeclaration - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitClassDeclaration(classDeclaration, parameters) {
        this.writeDescription(classDeclaration, parameters, 0);
        parameters.fileWriter.writeLine(
            0,
            '#[derive(Debug, Clone, Serialize, Deserialize)]'
        );
        parameters.fileWriter.writeLine(
            0,
            `pub struct ${classDeclaration.getName()} {`
        );

        this.visitField(
            {
                name: '$class',
                type: 'String',
            },
            parameters
        );

        classDeclaration.getProperties().forEach((property) => {
            parameters.fileWriter.writeLine(1, '');
            property.accept(this, { ...parameters, emittingClass: classDeclaration });
        });

        if (parameters.enableExtensionData) {
            // Rust structs have no inheritance, so every struct needs its own
            // catch-all field to keep the JSON properties it does not declare.
            parameters.fileWriter.writeLine(1, '');
            parameters.fileWriter.writeLine(1, '#[serde(flatten)]');
            parameters.fileWriter.writeLine(
                1,
                `pub ${this.getExtensionDataFieldName(classDeclaration)}: serde_json::Map<String, serde_json::Value>,`
            );
        }

        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        // Generate union enum for polymorphic types when subclasses exist
        // Only generate unions when explicitly requested via flattenSubclassesToUnion parameter
        // and when all subclasses are also in the current model file
        if (parameters.flattenSubclassesToUnion) {
            const localSubclasses = this.unionSubclasses(classDeclaration);

            if (localSubclasses.length > 0) {
                const unionName = `${classDeclaration.getName()}Union`;

                parameters.fileWriter.writeLine(
                    0,
                    '#[derive(Debug, Clone, Serialize, Deserialize)]'
                );
                parameters.fileWriter.writeLine(0, '#[serde(tag = "$class")]');
                parameters.fileWriter.writeLine(0, `pub enum ${unionName} {`);

                // Include the base class itself if it's not abstract
                if (!classDeclaration.isAbstract?.()) {
                    const baseClassName = classDeclaration.getName();
                    const fullyQualifiedName =
                        classDeclaration.getFullyQualifiedName();
                    parameters.fileWriter.writeLine(
                        1,
                        `#[serde(rename = "${fullyQualifiedName}")]`
                    );
                    parameters.fileWriter.writeLine(
                        1,
                        `${baseClassName}(${baseClassName}),`
                    );
                    parameters.fileWriter.writeLine(0, '');
                }

                localSubclasses
                    .forEach((subclass) => {
                        const subclassName = subclass.getName();
                        const fullyQualifiedName =
                            subclass.getFullyQualifiedName();
                        parameters.fileWriter.writeLine(
                            1,
                            `#[serde(rename = "${fullyQualifiedName}")]`
                        );
                        parameters.fileWriter.writeLine(
                            1,
                            `${subclassName}(${subclassName}),`
                        );
                        parameters.fileWriter.writeLine(0, '');
                    });

                parameters.fileWriter.writeLine(0, '}');
                parameters.fileWriter.writeLine(0, '');
            }
        }

        return null;
    }

    /**
     * Returns the name of the field that collects undeclared JSON properties
     * when the `enableExtensionData` parameter is set. The name is
     * `extension_data`, followed by as many underscores as needed so that it
     * does not clash with a field generated for one of the class properties.
     * @param {ClassDeclaration} classDeclaration - the class being visited
     * @return {String} the Rust field name
     * @private
     */
    getExtensionDataFieldName(classDeclaration) {
        const fieldNames = classDeclaration.getProperties().map((property) => {
            // visitRelationshipDeclaration drops the first `$` of a
            // relationship name before converting it
            const propertyName = property.isRelationship?.()
                ? property.getName().replace('$', '')
                : property.getName();
            return this.toValidRustName(propertyName);
        });
        let name = 'extension_data';
        while (fieldNames.includes(name)) {
            name += '_';
        }
        return name;
    }

    /**
     * Visitor design pattern
     * @param {Field} field - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitField(field, parameters) {
        // Check for decorators
        const decorators = field.getDecorators?.() || [];

        // Check for @literal decorator
        const hasLiteral = decorators.some(
            (decorator) => decorator.getName() === 'literal'
        );

        // Handle @literal decorator - generates constant field assignment
        if (hasLiteral) {
            const literalDecorator = decorators.find(
                (decorator) => decorator.getName() === 'literal'
            );
            const decoratorArguments = literalDecorator.getArguments();

            if (decoratorArguments && decoratorArguments.length > 0) {
                const enumValue = decoratorArguments[0];
                const fieldType = field.getType();

                // For literal decorators, we generate a constant assignment
                // Example: pub literal_test: MyEnum = MyEnum::MyValue;
                parameters.fileWriter.writeLine(
                    1,
                    `pub ${this.toValidRustName(
                        field.getName()
                    )}: ${fieldType} = ${fieldType}::${enumValue},`
                );
                return null;
            }
        }

        const useUnion = this.usesUnion(field, parameters.flattenSubclassesToUnion);

        let type = this.toRustType(field.type, useUnion);
        if (field.isArray?.()) {
            type = `Vec<${type}>`;
        } else if (this.isRecursive(field, parameters.flattenSubclassesToUnion, parameters.emittingClass)) {
            type = `Box<${type}>`;
        }

        // Handle HashMap fields separately with full DateTime serialization support
        if (!ModelUtil.isPrimitiveType(field.type) && ModelUtil.isMap(field)) {
            const mapDeclaration = field
                .getModelFile()
                .getType(field.getType());
            const mapKeyType = mapDeclaration.getKey().getType();
            const mapValueType = mapDeclaration.getValue().getType();

            let rustKeyType;
            let rustValueType;

            // Key
            if (ModelUtil.isPrimitiveType(mapKeyType)) {
                rustKeyType = this.toRustType(mapKeyType);
            } else if (ModelUtil.isScalar(mapDeclaration.getKey())) {
                const scalarDeclaration = mapDeclaration
                    .getModelFile()
                    .getType(mapDeclaration.getKey().getType());
                const scalarType = scalarDeclaration.getType();
                rustKeyType = this.toRustType(scalarType);
            } else {
                rustKeyType = mapKeyType;
            }

            // Value
            if (ModelUtil.isPrimitiveType(mapValueType)) {
                rustValueType = this.toRustType(mapValueType);
            } else if (ModelUtil.isScalar(mapDeclaration.getValue())) {
                const scalarDeclaration = mapDeclaration
                    .getModelFile()
                    .getType(mapDeclaration.getValue().getType());
                const scalarType = scalarDeclaration.getType();
                rustValueType = this.toRustType(scalarType);
            } else {
                rustValueType = mapValueType;
            }

            // Determine HashMap type
            let hashMapType = `HashMap<${rustKeyType}, ${rustValueType}>`;
            if (field.isOptional?.()) {
                hashMapType = this.wrapAsOption(hashMapType);
            }
            // Add description for HashMap fields
            this.writeDescription(field, parameters, 1);

            // Generate serde attributes for HashMap with DateTime serialization support
            parameters.fileWriter.writeLine(1, '#[serde(');
            parameters.fileWriter.writeLine(2, `rename = "${field.name}",`);

            // DateTime keys and values use the custom (de)serializers in utils.rs
            const isKeyDateTime = this.isDateField(mapKeyType);
            const isValueDateTime = this.isDateField(mapValueType);

            // Add skip_serializing_if for optional HashMap fields
            if (field.isOptional?.()) {
                parameters.fileWriter.writeLine(
                    2,
                    'skip_serializing_if = "Option::is_none",'
                );
                if (isKeyDateTime || isValueDateTime) {
                    // serde only treats a missing Option field as None when it
                    // deserializes the field itself, not with deserialize_with
                    parameters.fileWriter.writeLine(2, 'default,');
                }
            }

            if (isKeyDateTime && isValueDateTime) {
                // Both key and value are DateTime
                if (field.isOptional?.()) {
                    parameters.fileWriter.writeLine(
                        2,
                        'serialize_with = "serialize_hashmap_datetime_both_option",'
                    );
                    parameters.fileWriter.writeLine(
                        2,
                        'deserialize_with = "deserialize_hashmap_datetime_both_option",'
                    );
                } else {
                    parameters.fileWriter.writeLine(
                        2,
                        'serialize_with = "serialize_hashmap_datetime_both",'
                    );
                    parameters.fileWriter.writeLine(
                        2,
                        'deserialize_with = "deserialize_hashmap_datetime_both",'
                    );
                }
            } else if (isKeyDateTime) {
                // Only key is DateTime
                if (field.isOptional?.()) {
                    parameters.fileWriter.writeLine(
                        2,
                        'serialize_with = "serialize_hashmap_datetime_key_option",'
                    );
                    parameters.fileWriter.writeLine(
                        2,
                        'deserialize_with = "deserialize_hashmap_datetime_key_option",'
                    );
                } else {
                    parameters.fileWriter.writeLine(
                        2,
                        'serialize_with = "serialize_hashmap_datetime_key",'
                    );
                    parameters.fileWriter.writeLine(
                        2,
                        'deserialize_with = "deserialize_hashmap_datetime_key",'
                    );
                }
            } else if (isValueDateTime) {
                // Only value is DateTime
                if (field.isOptional?.()) {
                    parameters.fileWriter.writeLine(
                        2,
                        'serialize_with = "serialize_hashmap_datetime_value_option",'
                    );
                    parameters.fileWriter.writeLine(
                        2,
                        'deserialize_with = "deserialize_hashmap_datetime_value_option",'
                    );
                } else {
                    parameters.fileWriter.writeLine(
                        2,
                        'serialize_with = "serialize_hashmap_datetime_value",'
                    );
                    parameters.fileWriter.writeLine(
                        2,
                        'deserialize_with = "deserialize_hashmap_datetime_value",'
                    );
                }
            }

            parameters.fileWriter.writeLine(1, ')]');

            // Write the field declaration
            parameters.fileWriter.writeLine(
                1,
                `pub ${this.toValidRustName(field.getName())}: ${hashMapType},`
            );

            return null;
        }

        // Handle regular (non-HashMap) fields

        // Add description for regular fields
        this.writeDescription(field, parameters, 1);

        parameters.fileWriter.writeLine(1, '#[serde(');
        parameters.fileWriter.writeLine(2, `rename = "${field.name}",`);
        if (field.isOptional?.()) {
            parameters.fileWriter.writeLine(
                2,
                'skip_serializing_if = "Option::is_none",'
            );
            if (this.isDateField(field.type)) {
                // serde only treats a missing Option field as None when it
                // deserializes the field itself, not with deserialize_with
                parameters.fileWriter.writeLine(2, 'default,');
            }
            type = this.wrapAsOption(type);
        }
        if (this.isDateField(field.type)) {
            if (field.isArray?.() && field.isOptional?.()) {
                // Option<Vec<DateTime<Utc>>>
                parameters.fileWriter.writeLine(
                    2,
                    'serialize_with = "serialize_datetime_array_option",'
                );
                parameters.fileWriter.writeLine(
                    2,
                    'deserialize_with = "deserialize_datetime_array_option",'
                );
            } else if (field.isArray?.()) {
                // Vec<DateTime<Utc>>
                parameters.fileWriter.writeLine(
                    2,
                    'serialize_with = "serialize_datetime_array",'
                );
                parameters.fileWriter.writeLine(
                    2,
                    'deserialize_with = "deserialize_datetime_array",'
                );
            } else if (field.isOptional?.()) {
                // Option<DateTime<Utc>>
                parameters.fileWriter.writeLine(
                    2,
                    'serialize_with = "serialize_datetime_option",'
                );
                parameters.fileWriter.writeLine(
                    2,
                    'deserialize_with = "deserialize_datetime_option",'
                );
            } else {
                // DateTime<Utc>
                parameters.fileWriter.writeLine(
                    2,
                    'serialize_with = "serialize_datetime",'
                );
                parameters.fileWriter.writeLine(
                    2,
                    'deserialize_with = "deserialize_datetime",'
                );
            }
        }
        parameters.fileWriter.writeLine(1, ')]');

        parameters.fileWriter.writeLine(
            1,
            `pub ${this.toValidRustName(field.name)}: ${type},`
        );
        return null;
    }

    /**
     * @param {String} type - the type to be wrapped as option
     * @return {String} - the wrapped type
     * @private
     */
    wrapAsOption(type) {
        return `Option<${type}>`;
    }

    /**
     * Visitor design pattern
     * @param {EnumDeclaration} enumDeclaration - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitEnumDeclaration(enumDeclaration, parameters) {
        parameters.fileWriter.writeLine(
            0,
            '#[derive(Debug, Clone, Serialize, Deserialize)]'
        );
        parameters.fileWriter.writeLine(
            0,
            'pub enum ' + enumDeclaration.getName() + ' {'
        );
        enumDeclaration.getOwnProperties().forEach((property) => {
            property.accept(this, parameters);
        });
        parameters.fileWriter.writeLine(0, '}\n');
        return null;
    }

    /**
     * Visitor design pattern
     * @param {EnumValueDeclaration} enumValueDeclaration - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitEnumValueDeclaration(enumValueDeclaration, parameters) {
        const name = enumValueDeclaration.getName();
        parameters.fileWriter.writeLine(1, '#[allow(non_camel_case_types)]');
        parameters.fileWriter.writeLine(1, `${name},`);
        return null;
    }

    /**
     * Visitor design pattern
     * @param {MapDeclaration} mapDeclaration - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitMapDeclaration(mapDeclaration, parameters) {
        const keyType = this.toRustMapEntryType(mapDeclaration, mapDeclaration.getKey());
        const valueType = this.toRustMapEntryType(mapDeclaration, mapDeclaration.getValue());

        parameters.fileWriter.writeLine(
            0,
            `pub type ${mapDeclaration.getName()} = HashMap<${keyType}, ${valueType}>;`
        );
        parameters.fileWriter.writeLine(0, '');

        return null;
    }

    /**
     * Resolves the Rust type of a map key or value, unwrapping scalars
     * to their underlying primitive since scalars are not emitted.
     * @param {MapDeclaration} mapDeclaration - the owning map declaration
     * @param {Object} entry - the map key or value type
     * @return {string} the corresponding type in Rust
     * @private
     */
    toRustMapEntryType(mapDeclaration, entry) {
        const type = entry.getType();
        if (!ModelUtil.isPrimitiveType(type)) {
            const declaration = mapDeclaration.getModelFile().getType(type);
            if (declaration?.isScalarDeclaration?.()) {
                return this.toRustType(declaration.getType());
            }
        }
        return this.toRustType(type);
    }

    /**
     * Lists the subclasses that become variants of a declaration's union enum.
     * Subclasses from other model files are left out because the enum is
     * written into the declaring file, which cannot reference them.
     * @param {Declaration} declaration - the declaration that may have a union
     * @return {Declaration[]} the subclasses that are union variants
     * @private
     */
    unionSubclasses(declaration) {
        if (declaration?.isEnum?.() || declaration?.isMapDeclaration?.()) {
            return [];
        }
        return (declaration?.getDirectSubclasses?.() ?? []).filter(
            (subclass) =>
                subclass.getModelFile() === declaration.getModelFile() &&
                !subclass.isEnum?.()
        );
    }

    /**
     * Determines whether a property is emitted as a `<Type>Union` enum.
     * Relationships never are: they are written as the plain named type.
     * @param {Property} property - the property to check
     * @param {boolean} [flatten] - the flattenSubclassesToUnion parameter
     * @return {boolean} true if the property type is a union enum
     * @private
     */
    usesUnion(property, flatten = false) {
        if (property.isRelationship?.()) {
            return false;
        }
        const hasUnionDecorator = property
            .getDecorators?.()
            ?.some((decorator) => decorator.getName() === 'union');
        if (hasUnionDecorator) {
            return true;
        }
        if (!flatten || property.isPrimitive?.()) {
            return false;
        }
        try {
            const target = property
                .getParent()
                .getModelFile()
                .getModelManager()
                .getType(property.getFullyQualifiedTypeName());
            return this.unionSubclasses(target).length > 0;
        } catch (e) {
            return false;
        }
    }

    /**
     * Determines whether a non-array property refers back to its declaring
     * class, directly or through other classes, which makes the Rust struct
     * infinitely sized unless the property is boxed. Every traversed property
     * follows the same union rules as the generated field, because a union
     * enum holds a variant for each local subclass, and for the type itself
     * unless it is abstract. The walk is iterative so deep models cannot
     * exhaust the call stack.
     * @param {Property} property - the property to check
     * @param {boolean} [flatten] - the flattenSubclassesToUnion parameter
     * @param {ClassDeclaration} [emittingClass] - the class whose struct holds
     * the property; inherited properties are written into every subclass, so
     * this can differ from the property's declaring class
     * @return {boolean} true if the property type reaches the emitting class
     * @private
     */
    isRecursive(property, flatten = false, emittingClass = undefined) {
        const owner = emittingClass ?? property.getParent?.();
        const modelManager = owner?.getModelFile?.().getModelManager?.();
        const ownerName = owner?.getFullyQualifiedName?.();
        if (!ownerName || !modelManager || property.isPrimitive?.()) {
            return false;
        }
        const typesReachedBy = (p) => {
            const typeName = p.getFullyQualifiedTypeName();
            if (!this.usesUnion(p, flatten)) {
                return [typeName];
            }
            const target = modelManager.getType(typeName);
            const variants = this.unionSubclasses(target)
                .map((sub) => sub.getFullyQualifiedName());
            return target?.isAbstract?.() ? variants : [typeName, ...variants];
        };
        const seen = new Set();
        const pending = typesReachedBy(property);
        while (pending.length > 0) {
            const typeName = pending.pop();
            if (typeName === ownerName) {
                return true;
            }
            if (seen.has(typeName)) {
                continue;
            }
            seen.add(typeName);
            const declaration = modelManager.getType(typeName);
            if (!declaration?.isClassDeclaration?.() || declaration.isEnum?.()) {
                continue;
            }
            declaration
                .getProperties()
                .filter((p) => !p.isArray() && !p.isPrimitive())
                .forEach((p) => pending.push(...typesReachedBy(p)));
        }
        return false;
    }

    /**
     * Visitor design pattern
     * @param {RelationshipDeclaration} relationshipDeclaration - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitRelationshipDeclaration(relationshipDeclaration, parameters) {
        let type = relationshipDeclaration.type;
        if (relationshipDeclaration.isArray?.()) {
            type = `Vec<${type}>`;
        } else if (this.isRecursive(relationshipDeclaration, false, parameters.emittingClass)) {
            type = `Box<${type}>`;
        }
        if (relationshipDeclaration.isOptional?.()) {
            type = `Option<${type}>`;
        }
        this.writeDescription(relationshipDeclaration, parameters, 1);

        // Start serde attribute block
        parameters.fileWriter.writeLine(1, '#[serde(');
        parameters.fileWriter.writeLine(
            2,
            `rename = "${relationshipDeclaration.name}",`
        );

        // Add skip_serializing_if for optional relationships (consistent with visitField)
        if (relationshipDeclaration.isOptional?.()) {
            parameters.fileWriter.writeLine(
                2,
                'skip_serializing_if = "Option::is_none",'
            );
        }

        // Close serde attribute block
        parameters.fileWriter.writeLine(1, ')]');

        parameters.fileWriter.writeLine(
            1,
            `pub ${this.toValidRustName(
                relationshipDeclaration.name.replace('$', '')
            )}: ${type},`
        );
        return null;
    }

    /**
     * Converts a Concerto type to a Rust type. Primitive types are converted
     * everything else is passed through unchanged after validation.
     * @param {string} type - the concerto type
     * @param {boolean} useUnion - whether to use a union type (append 'Union' suffix)
     * @return {string} the corresponding type in Rust
     * @private
     */
    toRustType(type, useUnion = false) {
        // Validate input
        if (!type || typeof type !== 'string') {
            throwUnrecognizedType(type);
        }

        // Handle primitive types
        switch (type) {
        case 'DateTime':
            return 'DateTime<Utc>';
        case 'Boolean':
            return 'bool';
        case 'Long':
            return 'i64';
        case 'Integer':
            return 'i32';
        case 'Double':
            return 'f64';
        case 'String':
            return 'String';
        default: {
            // For non-primitive types, validate that they are valid identifiers
            // Valid identifiers should:
            // 1. Not be empty
            // 2. Start with a letter or underscore
            // 3. Contain only letters, numbers, underscores, and dots (for namespaced types)
            // 4. Not end with a dot
            // 5. Not contain invalid characters like spaces, hyphens, or special symbols
            const validIdentifierPattern =
                    /^[a-zA-Z_][a-zA-Z0-9_.]*[a-zA-Z0-9_]$|^[a-zA-Z_]$/;

            if (!validIdentifierPattern.test(type)) {
                throwUnrecognizedType(type);
            }

            // Add Union suffix if requested
            const unionSuffix = useUnion ? 'Union' : '';
            return `${type}${unionSuffix}`;
        }
        }
    }

    /**
     * Visitor design pattern
     * @param {String} type - the data type type to be checked
     * @return {Boolean} the result as boolean
     * @private
     */
    isDateField(type) {
        return type === 'DateTime';
    }

    /**
     * Visitor design pattern
     * @param {Object} parameters - the parameter
     * @private
     */
    addUtilsModelFile(parameters) {
        parameters.fileWriter.openFile('utils.rs');
        parameters.fileWriter.writeLine(0, 'use chrono::{ DateTime, Utc };');
        parameters.fileWriter.writeLine(
            0,
            'use serde::{ Deserialize, Serialize, Deserializer, Serializer };'
        );
        parameters.fileWriter.writeLine(1, '');
        parameters.fileWriter.writeLine(
            0,
            'pub fn serialize_datetime_option<S>(datetime: &Option<chrono::DateTime<Utc>>, serializer: S) -> Result<S::Ok, S::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'S: Serializer,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(1, 'match datetime {');
        parameters.fileWriter.writeLine(2, 'Some(dt) => {');
        parameters.fileWriter.writeLine(
            3,
            'serialize_datetime(&dt, serializer)'
        );
        parameters.fileWriter.writeLine(2, '},');
        parameters.fileWriter.writeLine(2, 'None => serializer.serialize_none(),');
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');
        parameters.fileWriter.writeLine(
            0,
            'pub fn deserialize_datetime_option<\'de, D>(deserializer: D) -> Result<Option<chrono::DateTime<Utc>>, D::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'D: Deserializer<\'de>,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'match deserialize_datetime(deserializer) {'
        );
        parameters.fileWriter.writeLine(2, 'Ok(result)=>Ok(Some(result)),');
        parameters.fileWriter.writeLine(2, 'Err(error) => Err(error),');
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');
        parameters.fileWriter.writeLine(
            0,
            'pub fn deserialize_datetime<\'de, D>(deserializer: D) -> Result<chrono::DateTime<Utc>, D::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'D: Deserializer<\'de>,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'let datetime_str = String::deserialize(deserializer)?;'
        );
        parameters.fileWriter.writeLine(
            1,
            'DateTime::parse_from_rfc3339(&datetime_str).map(|dt| dt.with_timezone(&Utc)).map_err(serde::de::Error::custom)'
        );
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(1, '');
        parameters.fileWriter.writeLine(
            0,
            'pub fn serialize_datetime<S>(datetime: &chrono::DateTime<Utc>, serializer: S) -> Result<S::Ok, S::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'S: Serializer,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'let datetime_str = datetime.format("%+").to_string();'
        );
        parameters.fileWriter.writeLine(
            1,
            'serializer.serialize_str(&datetime_str)'
        );
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        // Add DateTime array serializers
        parameters.fileWriter.writeLine(
            0,
            'pub fn serialize_datetime_array<S>(datetime_array: &Vec<chrono::DateTime<Utc>>, serializer: S) -> Result<S::Ok, S::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'S: Serializer,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'let datetime_strings: Vec<String> = datetime_array'
        );
        parameters.fileWriter.writeLine(2, '.iter()');
        parameters.fileWriter.writeLine(
            2,
            '.map(|dt| dt.format("%+").to_string())'
        );
        parameters.fileWriter.writeLine(2, '.collect();');
        parameters.fileWriter.writeLine(
            1,
            'datetime_strings.serialize(serializer)'
        );
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn deserialize_datetime_array<\'de, D>(deserializer: D) -> Result<Vec<chrono::DateTime<Utc>>, D::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'D: Deserializer<\'de>,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'let datetime_strings = Vec::<String>::deserialize(deserializer)?;'
        );
        parameters.fileWriter.writeLine(1, 'datetime_strings');
        parameters.fileWriter.writeLine(2, '.iter()');
        parameters.fileWriter.writeLine(
            2,
            '.map(|s| DateTime::parse_from_rfc3339(s).map(|dt| dt.with_timezone(&Utc)).map_err(serde::de::Error::custom))'
        );
        parameters.fileWriter.writeLine(2, '.collect()');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn serialize_datetime_array_option<S>(datetime_array: &Option<Vec<chrono::DateTime<Utc>>>, serializer: S) -> Result<S::Ok, S::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'S: Serializer,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(1, 'match datetime_array {');
        parameters.fileWriter.writeLine(2, 'Some(arr) => {');
        parameters.fileWriter.writeLine(
            3,
            'serialize_datetime_array(&arr, serializer)'
        );
        parameters.fileWriter.writeLine(2, '},');
        parameters.fileWriter.writeLine(
            2,
            'None => serializer.serialize_none(),'
        );
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn deserialize_datetime_array_option<\'de, D>(deserializer: D) -> Result<Option<Vec<chrono::DateTime<Utc>>>, D::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'D: Deserializer<\'de>,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'match Option::<Vec<String>>::deserialize(deserializer)? {'
        );
        parameters.fileWriter.writeLine(2, 'Some(datetime_strings) => {');
        parameters.fileWriter.writeLine(
            3,
            'let result: Result<Vec<_>, _> = datetime_strings'
        );
        parameters.fileWriter.writeLine(4, '.iter()');
        parameters.fileWriter.writeLine(
            4,
            '.map(|s| DateTime::parse_from_rfc3339(s).map(|dt| dt.with_timezone(&Utc)).map_err(serde::de::Error::custom))'
        );
        parameters.fileWriter.writeLine(4, '.collect();');
        parameters.fileWriter.writeLine(3, 'result.map(Some)');
        parameters.fileWriter.writeLine(2, '},');
        parameters.fileWriter.writeLine(2, 'None => Ok(None),');
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(0, '}');

        // Add HashMap DateTime serializers
        parameters.fileWriter.writeLine(0, '');
        parameters.fileWriter.writeLine(
            0,
            'pub fn serialize_hashmap_datetime_key<S>(hashmap: &std::collections::HashMap<chrono::DateTime<Utc>, String>, serializer: S) -> Result<S::Ok, S::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'S: Serializer,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'let string_map: std::collections::HashMap<String, String> = hashmap'
        );
        parameters.fileWriter.writeLine(2, '.iter()');
        parameters.fileWriter.writeLine(
            2,
            '.map(|(k, v)| (k.format("%+").to_string(), v.clone()))'
        );
        parameters.fileWriter.writeLine(2, '.collect();');
        parameters.fileWriter.writeLine(1, 'string_map.serialize(serializer)');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn deserialize_hashmap_datetime_key<\'de, D>(deserializer: D) -> Result<std::collections::HashMap<chrono::DateTime<Utc>, String>, D::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'D: Deserializer<\'de>,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'let string_map = std::collections::HashMap::<String, String>::deserialize(deserializer)?;'
        );
        parameters.fileWriter.writeLine(
            1,
            'let mut result = std::collections::HashMap::new();'
        );
        parameters.fileWriter.writeLine(1, 'for (k, v) in string_map {');
        parameters.fileWriter.writeLine(
            2,
            'let datetime_key = DateTime::parse_from_rfc3339(&k).map(|dt| dt.with_timezone(&Utc)).map_err(serde::de::Error::custom)?;'
        );
        parameters.fileWriter.writeLine(2, 'result.insert(datetime_key, v);');
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(1, 'Ok(result)');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn serialize_hashmap_datetime_value<S>(hashmap: &std::collections::HashMap<String, chrono::DateTime<Utc>>, serializer: S) -> Result<S::Ok, S::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'S: Serializer,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'let string_map: std::collections::HashMap<String, String> = hashmap'
        );
        parameters.fileWriter.writeLine(2, '.iter()');
        parameters.fileWriter.writeLine(
            2,
            '.map(|(k, v)| (k.clone(), v.format("%+").to_string()))'
        );
        parameters.fileWriter.writeLine(2, '.collect();');
        parameters.fileWriter.writeLine(1, 'string_map.serialize(serializer)');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn deserialize_hashmap_datetime_value<\'de, D>(deserializer: D) -> Result<std::collections::HashMap<String, chrono::DateTime<Utc>>, D::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'D: Deserializer<\'de>,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'let string_map = std::collections::HashMap::<String, String>::deserialize(deserializer)?;'
        );
        parameters.fileWriter.writeLine(
            1,
            'let mut result = std::collections::HashMap::new();'
        );
        parameters.fileWriter.writeLine(1, 'for (k, v) in string_map {');
        parameters.fileWriter.writeLine(
            2,
            'let datetime_value = DateTime::parse_from_rfc3339(&v).map(|dt| dt.with_timezone(&Utc)).map_err(serde::de::Error::custom)?;'
        );
        parameters.fileWriter.writeLine(2, 'result.insert(k, datetime_value);');
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(1, 'Ok(result)');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn serialize_hashmap_datetime_both<S>(hashmap: &std::collections::HashMap<chrono::DateTime<Utc>, chrono::DateTime<Utc>>, serializer: S) -> Result<S::Ok, S::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'S: Serializer,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'let string_map: std::collections::HashMap<String, String> = hashmap'
        );
        parameters.fileWriter.writeLine(2, '.iter()');
        parameters.fileWriter.writeLine(
            2,
            '.map(|(k, v)| (k.format("%+").to_string(), v.format("%+").to_string()))'
        );
        parameters.fileWriter.writeLine(2, '.collect();');
        parameters.fileWriter.writeLine(1, 'string_map.serialize(serializer)');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn deserialize_hashmap_datetime_both<\'de, D>(deserializer: D) -> Result<std::collections::HashMap<chrono::DateTime<Utc>, chrono::DateTime<Utc>>, D::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'D: Deserializer<\'de>,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'let string_map = std::collections::HashMap::<String, String>::deserialize(deserializer)?;'
        );
        parameters.fileWriter.writeLine(
            1,
            'let mut result = std::collections::HashMap::new();'
        );
        parameters.fileWriter.writeLine(1, 'for (k, v) in string_map {');
        parameters.fileWriter.writeLine(
            2,
            'let datetime_key = DateTime::parse_from_rfc3339(&k).map(|dt| dt.with_timezone(&Utc)).map_err(serde::de::Error::custom)?;'
        );
        parameters.fileWriter.writeLine(
            2,
            'let datetime_value = DateTime::parse_from_rfc3339(&v).map(|dt| dt.with_timezone(&Utc)).map_err(serde::de::Error::custom)?;'
        );
        parameters.fileWriter.writeLine(
            2,
            'result.insert(datetime_key, datetime_value);'
        );
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(1, 'Ok(result)');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        // Add optional HashMap DateTime serializers
        parameters.fileWriter.writeLine(
            0,
            'pub fn serialize_hashmap_datetime_key_option<S>(hashmap: &Option<std::collections::HashMap<chrono::DateTime<Utc>, String>>, serializer: S) -> Result<S::Ok, S::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'S: Serializer,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(1, 'match hashmap {');
        parameters.fileWriter.writeLine(
            2,
            'Some(map) => serialize_hashmap_datetime_key(map, serializer),'
        );
        parameters.fileWriter.writeLine(
            2,
            'None => serializer.serialize_none(),'
        );
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn deserialize_hashmap_datetime_key_option<\'de, D>(deserializer: D) -> Result<Option<std::collections::HashMap<chrono::DateTime<Utc>, String>>, D::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'D: Deserializer<\'de>,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'match Option::<std::collections::HashMap<String, String>>::deserialize(deserializer)? {'
        );
        parameters.fileWriter.writeLine(2, 'Some(string_map) => {');
        parameters.fileWriter.writeLine(
            3,
            'let mut result = std::collections::HashMap::new();'
        );
        parameters.fileWriter.writeLine(3, 'for (k, v) in string_map {');
        parameters.fileWriter.writeLine(
            4,
            'let datetime_key = DateTime::parse_from_rfc3339(&k).map(|dt| dt.with_timezone(&Utc)).map_err(serde::de::Error::custom)?;'
        );
        parameters.fileWriter.writeLine(4, 'result.insert(datetime_key, v);');
        parameters.fileWriter.writeLine(3, '}');
        parameters.fileWriter.writeLine(3, 'Ok(Some(result))');
        parameters.fileWriter.writeLine(2, '},');
        parameters.fileWriter.writeLine(2, 'None => Ok(None),');
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn serialize_hashmap_datetime_value_option<S>(hashmap: &Option<std::collections::HashMap<String, chrono::DateTime<Utc>>>, serializer: S) -> Result<S::Ok, S::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'S: Serializer,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(1, 'match hashmap {');
        parameters.fileWriter.writeLine(
            2,
            'Some(map) => serialize_hashmap_datetime_value(map, serializer),'
        );
        parameters.fileWriter.writeLine(
            2,
            'None => serializer.serialize_none(),'
        );
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn deserialize_hashmap_datetime_value_option<\'de, D>(deserializer: D) -> Result<Option<std::collections::HashMap<String, chrono::DateTime<Utc>>>, D::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'D: Deserializer<\'de>,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'match Option::<std::collections::HashMap<String, String>>::deserialize(deserializer)? {'
        );
        parameters.fileWriter.writeLine(2, 'Some(string_map) => {');
        parameters.fileWriter.writeLine(
            3,
            'let mut result = std::collections::HashMap::new();'
        );
        parameters.fileWriter.writeLine(3, 'for (k, v) in string_map {');
        parameters.fileWriter.writeLine(
            4,
            'let datetime_value = DateTime::parse_from_rfc3339(&v).map(|dt| dt.with_timezone(&Utc)).map_err(serde::de::Error::custom)?;'
        );
        parameters.fileWriter.writeLine(4, 'result.insert(k, datetime_value);');
        parameters.fileWriter.writeLine(3, '}');
        parameters.fileWriter.writeLine(3, 'Ok(Some(result))');
        parameters.fileWriter.writeLine(2, '},');
        parameters.fileWriter.writeLine(2, 'None => Ok(None),');
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn serialize_hashmap_datetime_both_option<S>(hashmap: &Option<std::collections::HashMap<chrono::DateTime<Utc>, chrono::DateTime<Utc>>>, serializer: S) -> Result<S::Ok, S::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'S: Serializer,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(1, 'match hashmap {');
        parameters.fileWriter.writeLine(
            2,
            'Some(map) => serialize_hashmap_datetime_both(map, serializer),'
        );
        parameters.fileWriter.writeLine(
            2,
            'None => serializer.serialize_none(),'
        );
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(0, '}');
        parameters.fileWriter.writeLine(0, '');

        parameters.fileWriter.writeLine(
            0,
            'pub fn deserialize_hashmap_datetime_both_option<\'de, D>(deserializer: D) -> Result<Option<std::collections::HashMap<chrono::DateTime<Utc>, chrono::DateTime<Utc>>>, D::Error>'
        );
        parameters.fileWriter.writeLine(0, 'where');
        parameters.fileWriter.writeLine(1, 'D: Deserializer<\'de>,');
        parameters.fileWriter.writeLine(0, '{');
        parameters.fileWriter.writeLine(
            1,
            'match Option::<std::collections::HashMap<String, String>>::deserialize(deserializer)? {'
        );
        parameters.fileWriter.writeLine(2, 'Some(string_map) => {');
        parameters.fileWriter.writeLine(
            3,
            'let mut result = std::collections::HashMap::new();'
        );
        parameters.fileWriter.writeLine(3, 'for (k, v) in string_map {');
        parameters.fileWriter.writeLine(
            4,
            'let datetime_key = DateTime::parse_from_rfc3339(&k).map(|dt| dt.with_timezone(&Utc)).map_err(serde::de::Error::custom)?;'
        );
        parameters.fileWriter.writeLine(
            4,
            'let datetime_value = DateTime::parse_from_rfc3339(&v).map(|dt| dt.with_timezone(&Utc)).map_err(serde::de::Error::custom)?;'
        );
        parameters.fileWriter.writeLine(
            4,
            'result.insert(datetime_key, datetime_value);'
        );
        parameters.fileWriter.writeLine(3, '}');
        parameters.fileWriter.writeLine(3, 'Ok(Some(result))');
        parameters.fileWriter.writeLine(2, '},');
        parameters.fileWriter.writeLine(2, 'None => Ok(None),');
        parameters.fileWriter.writeLine(1, '}');
        parameters.fileWriter.writeLine(0, '}');

        parameters.fileWriter.closeFile();
    }
    /**
     * Writes the description of a declaration or property as a Rust documentation comment.
     * @param {Object} thing - the declaration or property
     * @param {Object} parameters - the parameters
     * @param {number} indent - the indentation level
     * @private
     */
    writeDescription(thing, parameters, indent) {
        if (thing.getDescription && thing.getDescription()) {
            const description = thing.getDescription();
            // Split by newline to handle multi-line comments cleanly
            const lines = description.split(/\r?\n/);
            lines.forEach(line => {
                // Preserve leading whitespace (important for Markdown),
                // but trim trailing whitespace. For blank lines, emit
                // "///" without a trailing space.
                const trimmedEnd = line.replace(/\s+$/, '');
                if (trimmedEnd === '') {
                    parameters.fileWriter.writeLine(indent, '///');
                } else {
                    parameters.fileWriter.writeLine(indent, `/// ${trimmedEnd}`);
                }
            });
        }
    }
}

module.exports = RustVisitor;
