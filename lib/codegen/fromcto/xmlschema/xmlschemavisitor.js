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

// matches anything, including line breaks, which . does not match
const XS_ANY = '[\\s\\S]*';

/**
 * Convert the contents of a ModelManager
 * to an XML Schema.
 * Set a fileWriter property (instance of FileWriter) on the parameters
 * object to control where the generated code is written to disk.
 *
 * The validators of String, Integer, Long and Double properties, scalars and map
 * keys and values become facets of an anonymous simple type on their element:
 * length=[min,max] becomes xs:minLength and xs:maxLength, regex=/.../ becomes
 * xs:pattern, and range=[lower,upper] becomes xs:minInclusive and xs:maxInclusive.
 * A regex that an XML Schema pattern can't express (see toXsPattern), and a range
 * bound that can't be written as a value of the XML Schema type (see toXsBound), are
 * left out.
 * XML Schema counts a character outside the Basic Multilingual Plane as one
 * character, where JavaScript counts two, so lengths, . and negated character
 * classes can treat such characters differently.
 * libxml2, which xmllint uses, can reject a value that matches a pattern whose
 * alternatives start with different negated character classes, if both classes match
 * the first character of the value: ([^,]x|[^;]y) matches ay, but xmllint rejects it.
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
        parameters.fileWriter.writeLine(0, `<xs:schema xmlns:${namespace}="${namespace}" targetNamespace="${namespace}" elementFormDefault="qualified" xmlns:xs="http://www.w3.org/2001/XMLSchema" `);

        const importedNamespaces = [];
        for(let importedType of modelFile.getImports()) {
            const clazz = modelFile.getModelManager().getType(importedType);
            const { name: namespace } = ModelUtil.parseNamespace(clazz.getNamespace());
            if(importedNamespaces.indexOf(namespace) === -1){
                importedNamespaces.push(namespace);
                parameters.fileWriter.writeLine(0, `xmlns:${namespace}="${namespace}"`);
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
        parameters.fileWriter.writeLine(0, `<xs:element name="${typeName}" type="${namespace}:${typeName}"/>` );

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

        const keyType   = mapDeclaration.getKey().getType();
        const valueType = mapDeclaration.getValue().getType();

        const { name: namespace } = ModelUtil.parseNamespace(mapDeclaration.getNamespace());
        const mapName = this.toXsName(mapDeclaration.getName());

        // write the type representing the MapDeclaration, so that fields can refer to it
        parameters.fileWriter.writeLine(0, `<xs:complexType name="${mapName}">` );
        parameters.fileWriter.writeLine(1, '<xs:sequence>');
        parameters.fileWriter.writeLine(2, `<xs:element name="entry" type="${namespace}:${mapName}EntryType" minOccurs="0" maxOccurs="unbounded"/>`);
        parameters.fileWriter.writeLine(1, '</xs:sequence>');
        parameters.fileWriter.writeLine(0, '</xs:complexType>');

        // declare the element
        parameters.fileWriter.writeLine(0, `<xs:element name="${mapName}" type="${namespace}:${mapName}"/>` );

        // write the Entry type reprenting the schema of the MapDeclaration
        parameters.fileWriter.writeLine(0, `<xs:complexType name="${mapName}EntryType">` );
        parameters.fileWriter.writeLine(1, '<xs:sequence>');
        this.writeElement(parameters, 2, 'key', this.toXsType(keyType, mapDeclaration), '', this.getScalarValidator(keyType, mapDeclaration));
        this.writeElement(parameters, 2, 'value', this.toXsType(valueType, mapDeclaration), '', this.getScalarValidator(valueType, mapDeclaration));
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
            parameters.fileWriter.writeLine(1, `<xs:extension base="${namespace}:${this.toXsName(superClass.getName())}">` );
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
        parameters.fileWriter.writeLine(0, `<xs:element name="${className}" type="${namespace}:${className}"/>` );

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

        this.writeElement(parameters, 2, this.toXsName(field.getName()), this.toXsType(field.getFullyQualifiedTypeName()), this.toOccurs(field, isOptional), field.getValidator());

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
            return `${ModelUtil.parseNamespace(ModelUtil.getNamespace(type)).name}:${this.toXsName(ModelUtil.getShortName(type))}`;
        }
    }

    /**
     * Writes the declaration of an element. If the validator has facets for the type of
     * the element, the element declares an anonymous simple type that restricts its type
     * with those facets.
     * @param {Object} parameters - the parameter
     * @param {number} indent - the indentation of the element
     * @param {string} name - the name of the element
     * @param {string} type - the XML Schema type of the element
     * @param {string} occurs - the occurrence attributes of the element
     * @param {Object} [validator] - the string or number validator of the element, if any
     * @private
     */
    writeElement(parameters, indent, name, type, occurs, validator) {
        const facets = this.toXsFacets(type, validator);
        if (facets.length === 0) {
            parameters.fileWriter.writeLine(indent, `<xs:element name="${name}" type="${type}"${occurs}/>`);
            return;
        }

        parameters.fileWriter.writeLine(indent, `<xs:element name="${name}"${occurs}>`);
        parameters.fileWriter.writeLine(indent + 1, '<xs:simpleType>');
        parameters.fileWriter.writeLine(indent + 2, `<xs:restriction base="${type}">`);
        facets.forEach((facet) => {
            parameters.fileWriter.writeLine(indent + 3, facet);
        });
        parameters.fileWriter.writeLine(indent + 2, '</xs:restriction>');
        parameters.fileWriter.writeLine(indent + 1, '</xs:simpleType>');
        parameters.fileWriter.writeLine(indent, '</xs:element>');
    }

    /**
     * Returns the validator of the scalar that the key or value of a map declaration
     * refers to.
     * @param {string} type - the type of the map key or value
     * @param {MapDeclaration} mapDeclaration - the map declaration
     * @return {Object|null} the validator of the scalar, or null if the type is not a scalar
     * @private
     */
    getScalarValidator(type, mapDeclaration) {
        if (ModelUtil.isPrimitiveType(type)) {
            return null;
        }
        const typeDeclaration = mapDeclaration.getModelFile().getType(type);
        return typeDeclaration?.isScalarDeclaration?.() ? typeDeclaration.getValidator() : null;
    }

    /**
     * Returns the facets that express a validator as a restriction of an XML Schema type.
     * @param {string} type - the XML Schema type that the facets restrict
     * @param {Object} [validator] - the string or number validator, if any
     * @return {string[]} the facet elements, or an empty array if there are none
     * @private
     */
    toXsFacets(type, validator) {
        const facets = [];
        if (!validator) {
            return facets;
        }

        switch (type) {
        case 'xs:string': {
            if (typeof validator.getMinLength() === 'number') {
                facets.push(`<xs:minLength value="${validator.getMinLength()}"/>`);
            }
            if (typeof validator.getMaxLength() === 'number') {
                facets.push(`<xs:maxLength value="${validator.getMaxLength()}"/>`);
            }
            const pattern = validator.getRegex() ? this.toXsPattern(validator.getRegex()) : null;
            if (pattern !== null) {
                facets.push(`<xs:pattern value="${this.escapeXmlAttribute(pattern)}"/>`);
            }
            break;
        }
        case 'xs:integer':
        case 'xs:long':
        case 'xs:double': {
            const lowerBound = this.toXsBound(type, validator.getLowerBound());
            if (lowerBound !== null) {
                facets.push(`<xs:minInclusive value="${lowerBound}"/>`);
            }
            const upperBound = this.toXsBound(type, validator.getUpperBound());
            if (upperBound !== null) {
                facets.push(`<xs:maxInclusive value="${upperBound}"/>`);
            }
            break;
        }
        }
        return facets;
    }

    /**
     * Converts a bound of a range validator to a value of an XML Schema number type.
     * Concerto holds the bounds as JavaScript numbers, so a bound that can't be written
     * as a value of the type is left out: a Long bound of 2^63 or more in absolute value,
     * which xs:long can't hold (JavaScript reads 9223372036854775807 as 2^63), an Integer
     * bound of 1e21 or more in absolute value, which JavaScript writes with an exponent,
     * and an infinite bound, which is how JavaScript reads a number too large for a double.
     * @param {string} type - the XML Schema number type that the bound restricts
     * @param {number|null} bound - the lower or upper bound, or null if there is none
     * @return {string|null} the value of the bound, or null if it is left out
     * @private
     */
    toXsBound(type, bound) {
        const limit = { 'xs:integer': 1e21, 'xs:long': 2 ** 63 }[type] ?? Infinity;
        return Number.isFinite(bound) && Math.abs(bound) < limit ? String(bound) : null;
    }

    /**
     * Converts the regex of a string validator to an XML Schema pattern.
     *
     * A pattern must match the whole value, while a regex passes if it matches anywhere
     * in the value, so each alternative is padded with [\s\S]* at the ends that are not
     * anchored with ^ or $. \d, \w and \s are written as the characters they match in
     * JavaScript, because they match other characters in XML Schema. Non-capturing
     * groups become groups, and lazy quantifiers become greedy ones; neither changes
     * which values match. . is kept as it is, although in XML Schema it also matches
     * the line and paragraph separators U+2028 and U+2029.
     *
     * The regex can't be converted if it has the i, m, s, v or y flag, or uses lookarounds,
     * named groups, backreferences, \b, \B, \c, \p, \u or \x escapes, ^ or $ inside a
     * group, empty character classes, \D, \S or \W inside a character class other than
     * [\d\D], [\s\S] or [\w\W], character ranges that start with an escaped character,
     * characters that XML does not allow, or, without the u flag, characters outside the
     * Basic Multilingual Plane.
     * @param {RegExp} regex - the regex of a string validator
     * @return {string|null} the XML Schema pattern, or null if the regex can't be converted
     * @private
     */
    toXsPattern(regex) {
        const flags = regex.flags ?? '';
        if (/[imsvy]/.test(flags)) {
            return null;
        }
        const source = regex.source;
        // without the u flag a regex matches UTF-16 code units, so it sees two
        // characters where XML Schema sees one
        if (!flags.includes('u') && /[\uD800-\uDFFF]/.test(source)) {
            return null;
        }

        const branches = [{ start: false, end: false, parts: [] }];
        let depth = 0;
        let i = 0;
        while (i < source.length) {
            const branch = branches[branches.length - 1];
            const c = source[i];
            if (c === '|' && depth === 0) {
                branches.push({ start: false, end: false, parts: [] });
                i++;
                continue;
            }
            if (branch.end) {
                // $ is followed by more of the same alternative
                return null;
            }

            if (c === '^' || c === '$') {
                if (depth > 0 || (c === '^' && (branch.start || branch.parts.length > 0))) {
                    return null;
                }
                branch[c === '^' ? 'start' : 'end'] = true;
                i++;
            } else if (c === '\\') {
                const escape = this.toXsEscape(source[i + 1], false);
                if (!escape) {
                    return null;
                }
                branch.parts.push(escape.text);
                i += 2;
            } else if (c === '[') {
                const charClass = this.toXsCharClass(source, i);
                if (!charClass) {
                    return null;
                }
                branch.parts.push(charClass.text);
                i = charClass.end;
            } else if (c === '(') {
                if (source[i + 1] === '?') {
                    if (source[i + 2] !== ':') {
                        // a lookaround or a named group
                        return null;
                    }
                    i += 2;
                }
                branch.parts.push('(');
                depth++;
                i++;
            } else if (c === ')') {
                branch.parts.push(')');
                depth--;
                i++;
            } else if (c === '|' || c === '.') {
                branch.parts.push(c);
                i++;
            } else {
                const quantifier = /^(?:[*+?]|\{\d+(?:,\d*)?\})/.exec(source.slice(i));
                if (quantifier) {
                    branch.parts.push(quantifier[0]);
                    i += quantifier[0].length;
                    if (source[i] === '?') {
                        // lazy
                        i++;
                    }
                } else {
                    // a literal, including a { that does not start a quantifier
                    const literal = this.toXsLiteral(c, false);
                    if (literal === null) {
                        return null;
                    }
                    branch.parts.push(literal);
                    i++;
                }
            }
        }

        return branches
            .map((branch) => `${branch.start ? '' : XS_ANY}${branch.parts.join('')}${branch.end ? '' : XS_ANY}`)
            .join('|');
    }

    /**
     * Converts a character class of a regex to an XML Schema character class.
     * @param {string} source - the source of the regex
     * @param {number} start - the index of the [ that opens the class
     * @return {Object|null} the text of the class and the index after the ] that closes it,
     * or null if the class can't be converted
     * @private
     */
    toXsCharClass(source, start) {
        // [\d\D], [\s\S] and [\w\W] match any character, as [\s\S] does in XML Schema
        const anyChar = /^\[\\([DSWdsw])\\([DSWdsw])\]/.exec(source.slice(start));
        if (anyChar && anyChar[1] !== anyChar[2] && anyChar[1].toLowerCase() === anyChar[2].toLowerCase()) {
            return { text: '[\\s\\S]', end: start + anyChar[0].length };
        }

        let i = start + 1;
        const negated = source[i] === '^';
        if (negated) {
            i++;
        }

        const atoms = [];
        while (i < source.length && source[i] !== ']') {
            let atom = null;
            if (source[i] === '\\') {
                atom = this.toXsEscape(source[i + 1], true);
                i += 2;
            } else {
                const text = this.toXsLiteral(source[i], true);
                atom = text === null ? null : { text, char: source[i], isDash: source[i] === '-' };
                i++;
            }
            if (!atom) {
                return null;
            }
            atoms.push(atom);
        }
        // [] matches nothing and [^] matches anything; XML Schema has neither
        if (i >= source.length || atoms.length === 0) {
            return null;
        }

        let text = '';
        for (let k = 0; k < atoms.length; k++) {
            const [from, dash, to] = atoms.slice(k, k + 3);
            if (dash?.isDash && from.char !== undefined && to?.char !== undefined) {
                // libxml2 does not read a range that starts with an escaped character
                if (from.text !== from.char) {
                    return null;
                }
                text += `${from.text}-${to.text}`;
                k += 2;
            } else {
                text += from.text;
            }
        }
        return { text: `[${negated ? '^' : ''}${text}]`, end: i + 1 };
    }

    /**
     * Converts an escape of a regex to XML Schema.
     * @param {string} c - the character after the backslash
     * @param {boolean} inClass - whether the escape is inside a character class
     * @return {Object|null} the text of the escape and, if it stands for one character,
     * that character; or null if the escape can't be converted
     * @private
     */
    toXsEscape(c, inClass) {
        switch (c) {
        case 'd':
            return { text: inClass ? '0-9' : '[0-9]' };
        case 'w':
            return { text: inClass ? 'a-zA-Z0-9_' : '[a-zA-Z0-9_]' };
        case 's':
            // \s and \p{Z} are the characters of the JavaScript \s that XML allows, except U+FEFF
            return { text: inClass ? '\\s\\p{Z}' : '[\\s\\p{Z}]' };
        case 'D':
            return inClass ? null : { text: '[^0-9]' };
        case 'W':
            return inClass ? null : { text: '[^a-zA-Z0-9_]' };
        case 'S':
            return inClass ? null : { text: '[^\\s\\p{Z}]' };
        case 'n':
            return { text: '\\n', char: '\n' };
        case 'r':
            return { text: '\\r', char: '\r' };
        case 't':
            return { text: '\\t', char: '\t' };
        default: {
            // other letters and digits are boundaries, backreferences, or control,
            // property and code point escapes; the rest stand for themselves
            if (c === undefined || /[0-9A-Za-z]/.test(c)) {
                return null;
            }
            const text = this.toXsLiteral(c, inClass);
            return text === null ? null : { text, char: c };
        }
        }
    }

    /**
     * Converts a character of a regex to a literal character of an XML Schema pattern.
     * @param {string} c - the character
     * @param {boolean} inClass - whether the character is inside a character class
     * @return {string|null} the character, escaped if XML Schema gives it a meaning,
     * or null if XML does not allow the character
     * @private
     */
    toXsLiteral(c, inClass) {
        if ((inClass ? '\\[]-^' : '\\.?*+{}()[]|^').includes(c)) {
            return `\\${c}`;
        }
        if (c === '\t') {
            // XML reads a tab in an attribute value as a space
            return '\\t';
        }
        // XML does not allow the other control characters (RegExp.source escapes line breaks)
        return c < ' ' ? null : c;
    }

    /**
     * Escapes a string for use as the value of an XML attribute.
     * @param {string} value - the string to escape
     * @return {string} the escaped string
     * @private
     */
    escapeXmlAttribute(value) {
        return value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }
}

module.exports = XmlSchemaVisitor;
