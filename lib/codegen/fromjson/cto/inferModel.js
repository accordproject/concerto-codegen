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

const Writer = require('@accordproject/concerto-util').Writer;
const TypedStack = require('@accordproject/concerto-util').TypedStack;

const isoRegex = /^(-?(?:[1-9][0-9]*)?[0-9]{4})-(1[0-2]|0[1-9])-(3[01]|0[1-9]|[12][0-9])T(2[0-3]|[01][0-9]):([0-5][0-9]):([0-5][0-9])(.[0-9]+)?(Z)?$/gm;

/**
 * Capitalize the first letter of a string
 * @param {string} string the input string
 * @returns {string} input with first letter capitalized
 */
function capitalizeFirstLetter(string) {
    return string.charAt(0).toUpperCase() + string.slice(1);
}

/**
 * Computes an integer hashcode value for a string
 * @param {string} value the input string
 * @returns {number} the hashcode
 */
function hashCode(value) {
    let hash = 0, i, chr;
    for (i = 0; i < value.length; i++) {
        chr   = value.charCodeAt(i);
        hash  = ((hash << 5) - hash) + chr;
        hash |= 0; // Convert to 32bit integer
    }
    return hash;
}

/**
 * Returns true if val is an object
 * @param {*} val the value to test
 * @returns {Boolean} true if val is an object
 */
function isObject(val) {
    if (val === null) {
        return false;
    }
    return ((typeof val === 'function') || (typeof val === 'object'));
}

/**
 * Returns true if val is a boolean
 * @param {*} val the value to test
 * @returns {Boolean} true if val is a boolean
 */
function isBoolean(val) {
    return val === true || val === false || toString.call(val) === '[object Boolean]';
}

/**
 * Returns true if val is null
 * @param {*} val the value to test
 * @returns {Boolean} true if val is null
 */
function isNull(val) {
    return val === null;
}

/**
 * Returns true if val is an array
 * @param {*} val the value to test
 * @returns {Boolean} true if val is an array
 */
function isArray(val) {
    return !isNull(val) && Array.isArray(val);
}

/**
 * Returns true if val is a string
 * @param {*} val the value to test
 * @returns {Boolean} true if val is a string
 */
function isString(val) {
    return (typeof val === 'string' || val instanceof String);
}

/**
 * Returns true if val is a date time
 * @param {*} val the value to test
 * @returns {Boolean} true if val is a string
 */
function isDateTime(val) {
    return !isNull(val) && isString(val) && val.match(isoRegex);
}

/**
 * Returns true if val is an integer
 * @param {*} val the value to test
 * @returns {Boolean} true if val is a string
 */
function isInteger(val) {
    if (isNull(val) || isNaN(val) || typeof val !== 'number') {
        return false;
    }
    return Number.isInteger(val);
}

/**
 * Returns true if val is an integer
 * @param {*} val the value to test
 * @returns {Boolean} true if val is a string
 */
function isDouble(val) {
    return (!isNull(val) && !isNaN(val) && typeof val === 'number' && !Number.isInteger(val));
}

/**
 * Get the primitive Concerto type for an input
 * @param {*} input the input object
 * @returns {string} the Concerto type
 */
function getType(input) {
    if (isDouble(input)) {
        return 'Double';
    }
    else if (isInteger(input)) {
        return 'Integer';
    } else if (isBoolean(input)) {
        return 'Boolean';
    } else if (isDateTime(input)) {
        return 'DateTime';
    } else if (isString(input)) {
        return 'String';
    }
    else {
        // nulls are assumed to be String
        return 'String';
    }
}

/**
 * Get the primitive Concerto type that fits all of the values
 * @param {Array} values the input values
 * @returns {string} the Concerto type
 */
function getCommonType(values) {
    const types = [...new Set(values.map(getType))];
    if (types.length === 2) {
        // An Integer is also a valid Double, and a DateTime is also a valid String
        if (types.includes('Integer') && types.includes('Double')) {
            return 'Double';
        }
        if (types.includes('DateTime') && types.includes('String')) {
            return 'String';
        }
    }
    // Concerto can't describe any other mix of types, so use the first one.
    // Without any values the type is assumed to be String.
    return types[0] ?? 'String';
}

/**
 * Handles all the values that were found for an object type
 * @param {string} name the name of the type being processed
 * @param {*} context the processing context
 * @param {Array<object>} objects the input objects
 * @returns {object} an object for the type
 */
function handleObjects(name, context, objects) {
    const typeDef = {
        type: capitalizeFirstLetter(name),
        fields : []
    };
    context.parents.push(typeDef);
    context[typeDef.type] = typeDef;
    const me = context.parents.peek();

    const keys = new Set(objects.flatMap(object => Object.keys(object)));
    keys.forEach(key => {
        // The key can also be the name of an inherited property, like "constructor"
        const values = objects.map(object => Object.hasOwn(object, key) ? object[key] : undefined);
        // Note: handleObjects and handleValues are mutually recursive
        const result = handleValues(key, context, values); // eslint-disable-line no-use-before-define
        me.fields.push(result);
    });
    me.hash = hashCode(JSON.stringify(me.fields));
    context.parents.pop();
    return {
        name,
        type: typeDef.type,
        array: '',
        optional : ''
    };
}

/**
 * Handles all the values that were found for a field
 * @param {string} name the name of the type being processed
 * @param {*} context the processing context
 * @param {Array} values the input values, undefined where the field is missing
 * @returns {object} an object for the type
 */
function handleValues(name, context, values) {
    const present = values.filter(value => value !== null && value !== undefined);
    const optional = present.length < values.length ? 'optional' : '';

    const arrays = present.filter(isArray);
    if (arrays.length > 0) {
        const items = arrays.flat();
        const objects = items.filter(isObject);
        const result = objects.length > 0
            ? handleObjects(name, context, objects)
            : { name, type: getCommonType(items) };
        return { ...result, array: '[]', optional };
    }

    const objects = present.filter(isObject);
    if (objects.length > 0) {
        return { ...handleObjects(name, context, objects), optional };
    }

    return { name, type: getCommonType(present), array: '', optional };
}

/**
 * Detect duplicate types and remove them
 * @param {*} context the context
 */
function removeDuplicateTypes(context) {
    const typeMap = {};
    Object.values(context).forEach(typeDef => {
        if(!typeMap[typeDef.hash]) {
            typeMap[typeDef.hash] = typeDef;
        }
    });

    Object.values(context).forEach(typeDef => {
        Object.values(typeDef.fields).forEach(fieldDef => {
            if(context[fieldDef.type]) {
                const dupeTypeDef = typeMap[context[fieldDef.type].hash];
                if(dupeTypeDef && fieldDef.type !== dupeTypeDef.type) {
                    // console.log(`Removed ${fieldDef.type} and replaced with ${dupeTypeDef.type}`);
                    delete context[fieldDef.type];
                    fieldDef.type = dupeTypeDef.type;
                }
            }
        });
    });

    // console.log(typeMap);
}

/**
 * Infers a Concerto model from a JSON instance.
 * @param {string} namespace the namespace to use for the model
 * @param {*} rootTypeName the name for the root concept
 * @param {*} input the input json object
 * @returns {string} the Concerto model
 */
function inferModel(namespace, rootTypeName, input) {
    const writer = new Writer();

    const context = {
        parents : new TypedStack()
    };
    handleValues(rootTypeName, context, [input]);
    delete context.parents;
    removeDuplicateTypes(context);
    // console.log(JSON.stringify(context, null, 2));

    writer.writeLine( 0, `namespace ${namespace}`);
    Object.values(context).forEach(type => {
        writer.writeLine( 0, `concept ${type.type} {`);
        type.fields.forEach( field => writer.writeLine( 1, `o ${field.type}${field.array} ${field.name} ${field.optional}`));
        writer.writeLine( 0, '}');
    });

    return writer.getBuffer();
}

module.exports = inferModel;
