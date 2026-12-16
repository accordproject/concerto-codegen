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

/**
 * Convert the contents of a ModelManager to TypeScript code.
 * All generated code is placed into the 'main' package. Set a
 * fileWriter property (instance of FileWriter) on the parameters
 * object to control where the generated code is written to disk.
 *
 * @private
 * @class
 * @memberof module:concerto-codegen
 */
class TypescriptVisitor {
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
        } else if (thing.isScalarDeclaration?.()) {
            return this.visitScalarDeclaration(thing, parameters);
        } else if (thing.isEnum?.()) {
            return this.visitEnumDeclaration(thing, parameters);
        } else if (thing.isClassDeclaration?.()) {
            return this.visitClassDeclaration(thing, parameters);
        } else if (thing.isMapDeclaration?.()) {
            return this.visitMapDeclaration(thing, parameters);
        } else if (thing.isTypeScalar?.()) {
            return this.visitScalarField(thing, parameters);
        } else if (thing.isField?.()) {
            return this.visitField(thing, parameters);
        } else if (thing.isRelationship?.()) {
            return this.visitRelationship(thing, parameters);
        } else if (thing.isEnumValue?.()) {
            return this.visitEnumValueDeclaration(thing, parameters);
        } else {
            throwUnrecognizedType(thing);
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
        parameters.fileWriter.openFile(modelFile.getNamespace() + '.ts');

        parameters.fileWriter.writeLine(0, '/* eslint-disable @typescript-eslint/no-empty-interface */');
        parameters.fileWriter.writeLine(0, `// Generated code for namespace: ${modelFile.getNamespace()}`);

        // Compute the types we need to import (based on all the types of the properites
        // as well as all the super types) for all the classes in this model file
        parameters.fileWriter.writeLine(0, '\n// imports');
        const aliasedTypesMap = new Map();
        const modelManager = modelFile.getModelManager?.();
        modelFile.imports.forEach((imp) => {
            if (imp.$class === 'concerto.metamodel@1.0.0.ImportTypes' && imp.aliasedTypes) {
                imp.aliasedTypes.forEach(type => {
                    const decl = this.getTypeSafe(modelManager, `${imp.namespace}.${type.name}`);
                    if (this.isUnprefixedDeclaration(decl)) {
                        aliasedTypesMap.set(`${imp.namespace}.${type.name}`, type.aliasedName);
                    } else {
                        aliasedTypesMap.set(`${imp.namespace}.I${type.name}`, `I${type.aliasedName}`);
                    }
                });
            }
        });

        const properties = new Map();
        const addImport = (namespace, name) => {
            if (!properties.has(namespace)) {
                properties.set(namespace, new Set());
            }
            properties.get(namespace).add(name);
        };

        const addMapMemberImport = (member) => {
            const memberType = member.getType();
            if (ModelUtil.isPrimitiveType(memberType)) {
                return;
            }
            const fqn = modelFile.getFullyQualifiedTypeName?.(memberType) ||
                modelFile.getImports().find(i => ModelUtil.getShortName(i) === memberType) ||
                `${modelFile.getNamespace()}.${memberType}`;
            const typeNamespace = ModelUtil.getNamespace(fqn);
            const typeShortName = ModelUtil.getShortName(fqn);
            if (ModelUtil.isScalar(member)) {
                addImport(typeNamespace, typeShortName);
                return;
            }
            const memberDecl = this.getTypeSafe(modelManager, fqn);
            addImport(typeNamespace, this.isUnprefixedDeclaration(memberDecl) ? typeShortName : `I${typeShortName}`);
        };

        modelFile.getAllDeclarations()
            .filter(declaration => !declaration.isScalarDeclaration?.())
            .forEach(declaration => {
                if (declaration.isMapDeclaration?.()) {
                    addMapMemberImport(declaration.getKey());
                    addMapMemberImport(declaration.getValue());
                } else if (!declaration.isEnum()) {
                    if (declaration.getSuperType()) {
                        const typeNamespace = ModelUtil.getNamespace(declaration.getSuperType());
                        const typeName = ModelUtil.getShortName(declaration.getSuperType());
                        addImport(typeNamespace, `I${typeName}`);
                    }

                    declaration.getProperties().forEach(property => {
                        if (!property.isPrimitive()) {
                            const typeNamespace = ModelUtil.getNamespace(property.getFullyQualifiedTypeName());
                            const typeName = ModelUtil.getShortName(property.getFullyQualifiedTypeName());
                            const isMapRef = declaration.getModelFile().getModelManager().getType(property.getFullyQualifiedTypeName?.()).isMapDeclaration?.();
                            addImport(typeNamespace,
                                property.isTypeEnum?.() || property.isTypeScalar?.() || isMapRef ? typeName : `I${typeName}`);
                        }
                    });

                    const subclasses = declaration.getDirectSubclasses();
                    if (subclasses && subclasses.length > 0) {
                        parameters.fileWriter.writeLine(0, '\n// Warning: Beware of circular dependencies when modifying these imports');

                        // Group subclasses by namespace
                        const namespaceBuckets = {};
                        subclasses.map(subclass => {
                            const bucket = namespaceBuckets[subclass.getNamespace()];
                            if (bucket){
                                bucket.push(subclass);
                            } else {
                                namespaceBuckets[subclass.getNamespace()] = [subclass];
                            }
                        });
                        Object.entries(namespaceBuckets)
                            .filter(([namespace]) => namespace !== modelFile.getNamespace()) // Skip own namespace
                            .map(([namespace, bucket]) => {
                                parameters.fileWriter.writeLine(0, `import type {\n\t${bucket.map(subclass => subclass.isEnum() ? subclass.getName() : `I${subclass.getName()}`).join(',\n\t') }\n} from './${namespace}';`);
                            });
                    }
                }
            });

        const uniqueNamespaces = new Set(
            modelFile.getImports()
                .map(importString => ModelUtil.getNamespace(importString))
                .filter(namespace => namespace !== modelFile.getNamespace())
        );
        uniqueNamespaces.forEach(namespace => {
            const propertyTypeNames = properties.get(namespace);
            if (propertyTypeNames) {
                const csvPropertyTypeNames = Array.from(propertyTypeNames).map(type => {
                    const fqnType = `${namespace}.${type}`;
                    return aliasedTypesMap.has(fqnType) ? `${type} as ${aliasedTypesMap.get(fqnType)}` : type;
                }).join(',');

                parameters.fileWriter.writeLine(0, `import {${csvPropertyTypeNames}} from './${namespace}';`);
            }
        });

        parameters.fileWriter.writeLine(0, '\n// interfaces');
        parameters.aliasedTypesMap = aliasedTypesMap;
        modelFile.getAllDeclarations().forEach((decl) => {
            decl.accept(this, parameters);
        });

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

        parameters.fileWriter.writeLine(0, 'export enum ' + enumDeclaration.getName() + ' {');

        enumDeclaration.getOwnProperties().forEach((property) => {
            property.accept(this, parameters);
        });

        parameters.fileWriter.writeLine(0, '}\n');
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

        let superType = '';
        const type = classDeclaration.getSuperType();
        if (type) {
            const namespace = ModelUtil.getNamespace(type);
            const shortName = `I${ModelUtil.getShortName(type)}`;
            const fullType = `${namespace}.${shortName}`;
            superType = ` extends ${parameters.aliasedTypesMap.get(fullType) || shortName}`;
        }
        parameters.fileWriter.writeLine(0, `export interface I${classDeclaration.getName()}${superType} {`);
        if(!classDeclaration.getSuperType()) {
            parameters.fileWriter.writeLine(1, '$class: string;');
        }

        classDeclaration.getOwnProperties().forEach((property) => {
            property.accept(this, parameters);
        });

        parameters.fileWriter.writeLine(0, '}\n');

        // If there exists direct subclasses for this declaration then generate a union for it
        const subclasses = classDeclaration.getDirectSubclasses();
        if (subclasses && subclasses.length > 0) {
            parameters.fileWriter.writeLine(0, 'export type ' + classDeclaration.getName() +
                'Union = ' + subclasses.filter(declaration => !declaration.isEnum()).map(subclass => `I${subclass.getName()}`).join(' | \n') + ';\n');
        }
        return null;
    }

    /**
     * Visitor design pattern
     * @param {Object} scalarDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitScalarDeclaration(scalarDeclaration, parameters) {
        const tsType = this.toTsType(scalarDeclaration.getType(), false, false);
        parameters.fileWriter.writeLine(0, `export type ${scalarDeclaration.getName()} = ${tsType};\n`);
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
        let optional = '';

        if (field.isArray()) {
            array = '[]';
        }

        if (field.isOptional() || parameters.forceOptional) {
            optional = '?';
        }
        const isEnumRef = field.isPrimitive() ? false
            : field.getParent().getModelFile().getModelManager().getType(field.getFullyQualifiedTypeName()).isEnum();

        const isMapRef = field.isPrimitive() ? false : field.getParent().getModelFile().getModelManager().getType(field.getFullyQualifiedTypeName?.()).isMapDeclaration?.();

        const decorators = field.getDecorators();
        const hasUnion = decorators?.some(decorator => decorator.getName() === 'union');
        const hasLiteral = decorators?.some(decorator => decorator.getName() === 'literal');
        let literal = '';
        if (hasLiteral) {
            const decoratorArguments = decorators.find(decorator => decorator.getName() === 'literal').getArguments();
            decoratorArguments.length > 0 && (literal = ` = ${field.getType()}.${decoratorArguments}`);
        }

        let tsType = this.toTsType(field.getType(), !isEnumRef && !hasUnion && !isMapRef, hasUnion);

        // If there exists direct subclasses for this field's declaration then use the union type instead
        if (!!parameters.flattenSubclassesToUnion & !field.isPrimitive()) {
            const subclasses = field.getParent().getModelFile().getModelManager().getType(field.getFullyQualifiedTypeName()).getDirectSubclasses();
            if (subclasses && subclasses.length > 0) {
                const useUnion = !(isEnumRef || isMapRef);
                tsType = this.toTsType(field.getType(), !useUnion, useUnion);
            }
        }

        if (literal) {
            parameters.fileWriter.writeLine(1, field.getName() + literal + ';');
        } else {
            parameters.fileWriter.writeLine(1, field.getName() + optional + ': ' + tsType + array + literal + ';');
        }

        return null;
    }

    /**
     * Visitor design pattern - handles fields whose type is a scalar declaration
     * @param {Object} field - the scalar-typed field being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    visitScalarField(field, parameters) {
        let array = field.isArray() ? '[]' : '';
        let optional = field.isOptional() ? '?' : '';
        parameters.fileWriter.writeLine(1, field.getName() + optional + ': ' + field.getType() + array + ';');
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
        const name = enumValueDeclaration.getName();
        parameters.fileWriter.writeLine(1,`${name} = '${name}',`);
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
        const mapKeyType = mapDeclaration.getKey().getType();
        const mapValueType = mapDeclaration.getValue().getType();

        let keyType;
        let valueType;

        // Map Key Type
        if (ModelUtil.isPrimitiveType(mapKeyType)) {
            keyType = this.toTsType(mapDeclaration.getKey().getType(), false, false);
        } else if (ModelUtil.isScalar(mapDeclaration.getKey())) {
            keyType = mapKeyType;
        }

        // Map Value Type
        if (ModelUtil.isPrimitiveType(mapValueType)) {
            valueType = this.toTsType(mapDeclaration.getValue().getType(), false, false);
        } else if (ModelUtil.isScalar(mapDeclaration.getValue())) {
            valueType = mapValueType;
        } else {
            const valueDecl = mapDeclaration.getModelFile().getType(mapValueType);
            const isEnum = valueDecl?.isEnum?.();
            valueType = this.toTsType(mapValueType, !isEnum, false);
        }

        parameters.fileWriter.writeLine(0, 'export type ' + mapDeclaration.getName() + ` = Map<${keyType}, ${valueType}>;\n` );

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
        let optional='';

        if (relationship.isArray()) {
            array = '[]';
        }

        if (relationship.isOptional()) {
            optional = '?';
        }

        // we export all relationships
        parameters.fileWriter.writeLine(1, relationship.getName() + optional + ': ' + this.toTsType(relationship.getType(), true) + array + ';');
        return null;
    }

    /**
     * Converts a Concerto type to a Typescript  type. Primitive types are converted
     * everything else is passed through unchanged.
     * @param {string} type  - the concerto type
     * @param {boolean} useInterface  - whether to use an interface type
     * @param {boolean} useUnion  - whether to use a union type
     * @return {string} the corresponding type in Typescript
     * @private
     */
    toTsType(type, useInterface, useUnion) {
        switch (type) {
        case 'DateTime':
            return 'string';
        case 'Boolean':
            return 'boolean';
        case 'String':
            return 'string';
        case 'Double':
            return 'number';
        case 'Long':
            return 'number';
        case 'Integer':
            return 'number';
        default: {
            let interfacePrefix = '';
            let union = '';
            if (useInterface) {
                interfacePrefix = 'I';
            }

            if (useUnion) {
                union = 'Union';
            }

            return `${interfacePrefix}${type}${union}`;
        }
        }
    }

    /**
     * Safely resolves a declaration from a ModelManager without throwing on unstubbed mocks.
     * @param {ModelManager} [modelManager] - the model manager
     * @param {string} fqn - fully qualified Concerto type name
     * @return {Object|null} the declaration, or null if unavailable
     * @private
     */
    getTypeSafe(modelManager, fqn) {
        if (!modelManager?.getType) {
            return null;
        }
        try {
            return modelManager.getType(fqn) || null;
        } catch (err) {
            return null;
        }
    }

    /**
     * Returns true for declarations emitted without an `I` prefix in TypeScript.
     * @param {Object} [declaration] - the Concerto declaration
     * @return {boolean} true for enum, scalar, and map declarations
     * @private
     */
    isUnprefixedDeclaration(declaration) {
        return !!(declaration?.isEnum?.() || declaration?.isScalarDeclaration?.() || declaration?.isMapDeclaration?.());
    }
}

module.exports = TypescriptVisitor;
