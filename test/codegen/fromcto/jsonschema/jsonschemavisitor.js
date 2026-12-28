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

const Ajv = require('ajv');
const fs = require('fs');
const path = require('path');
const { expect } = require('chai');
const chai = require('chai');
chai.should();

const FileWriter = require('@accordproject/concerto-util').FileWriter;
const ModelManager = require('@accordproject/concerto-core').ModelManager;
const Factory = require('@accordproject/concerto-core').Factory;
const Serializer = require('@accordproject/concerto-core').Serializer;
const JSONSchemaVisitor = require('../../../../lib/codegen/fromcto/jsonschema/jsonschemavisitor.js');
const RecursionDetectionVisitor = require('../../../../lib/codegen/fromcto/jsonschema/recursionvisitor.js');

const MODEL_BOUNDS = `
namespace test@1.0.0

concept Test {
  o String myString regex=/abc.*/
  o Integer intLowerUpper range=[-1,1]
  o Integer intLower range=[-1,]
  o Integer intUpper range=[,1]
  o Long longLowerUpper range=[-1,1]
  o Long longLower range=[-1,]
  o Long longUpper range=[,1]
  o Double doubleLowerUpper range=[-1.2,1.2]
  o Double doubleLower range=[-1.2,]
  o Double doubleUpper range=[,1.2]
}
`;

const MODEL_SIMPLE = `
namespace test@1.0.0

enum Color {
  o RED
  o GREEN
  o BLUE
}

scalar Email extends String

abstract transaction Base identified by id {
  o String id
}

concept Money {
  o Double value
  o String currencyCode
}

transaction MyRequest extends Base {
  o String name
  o DateTime date
  o Integer age
  o Money money
  o Color color
  o Email email
}
`;

const MODEL_SIMPLE_2 = `
namespace test2@1.0.0

concept Vehicle {
  o String model
  o String make
}
`;

const MODEL_RECURSIVE_COMPLEX = `
namespace org.accordproject.ergo.monitor@1.0.0

@Important
enum Color {
  o RED
  o GREEN
  o BLUE
}

participant Person identified by ssn {
  o String ssn
}

asset Car identified by vin {
  o String vin
}

transaction SellCar identified by id {
  o String id
  --> Car car
  --> Person seller
  --> Person buyer
}

/**
 * CPU time for a compilation phase (single phase, cummulative for that phase, total since process started)
 */
@Test("one", true, "two", 2, "three", 3.14)
concept Phase {
  @Name
  o String name regex=/abc.*/
  o Double single default=5.0 range=[0.0,10.5]
  o Double cummulative range=[0.0,100.0]
  o Double total range=[50.0,]
  o Integer test range=[-10,10] optional
  o Phase[] subphases
  o Boolean myBoolean
  o DateTime myDateTime
  o Color myColor
  @Friend
  --> Person[] friends
  o Car myCar
}

/**
 * Monitor
 */
concept Monitor {
  @MonitorDecorator("test")
  o Phase[] phases
}`;

const MODEL_RECURSIVE_SIMPLE = `
namespace recursive@1.0.0

enum Role {
  o HR
  o MARKETING
  o ENGINEERING
}

asset Factory identified by id {
  o String id
  o Address address
}

concept Address {
  o String street
  o Person[] inhabitants
}

concept Person {
  o String name
  o Role role
  --> Factory factory
  o Address address
}
`;

const UUID_SCALAR = `
namespace concerto.scalar@1.0.0

scalar UUID extends String default="00000000-0000-0000-0000-000000000000" regex=/^[{]?[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}[}]?$/
`;

const MODEL_SIMPLE3 = `
namespace test@1.0.0

import concerto.scalar@1.0.0.{ UUID }

concept OtherThing identified by id {
    o UUID id
    o String someId
}
`;


const MODEL_MAP_STRING = `
namespace test@1.0.0

map Dictionary {
  o String
  o String
}

concept Foo {
    o Dictionary dictionary
}
`;

const MODEL_MAP_NUMBER = `
namespace test@1.0.0

map Dictionary {
  o String
  o Double
}

concept Foo {
    o Dictionary dictionary
}
`;

const MODEL_MAP_BOOLEAN = `
namespace test@1.0.0

map Dictionary {
  o String
  o Boolean
}

concept Foo {
    o Dictionary dictionary
}
`;

const MODEL_MAP_COMPLEX = `
namespace test@1.0.0

concept Person {
  o String name
}
map Dictionary {
  o String
  o Person
}

concept Foo {
    o Dictionary dictionary
}
`;

const MODEL_RELATIONSHIP_SIMPLE = `
namespace test@1.0.0

import concerto.scalar@1.0.0.{ UUID }

concept OtherThing identified by id {
    o UUID id
    o String someId
}

concept SomeOtherThing identified {
    o Integer intField
    --> OtherThing otherThingId
}
`;

const MODEL_NON_EMPTY_ENUMS = `
namespace test@1.0.0

enum Level {
    o NONE
}

enum Role {
    o ADMIN
    o USER
}

map Tags {
    o String
    o String
}
`;

const MODEL_EMPTY_ENUM = `
namespace test@1.0.0

enum Level {}
`;

describe('JSONSchema (samples)', function () {

    describe('samples', () => {

        it('should detect simple recursive model', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_RECURSIVE_SIMPLE );
            const visitor = new RecursionDetectionVisitor();
            const type = modelManager.getType('recursive@1.0.0.Person');
            const result = type.accept(visitor, {stack: []});
            expect(result).equal(true);
        });

        it('should detect simple recursive model 2', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_RECURSIVE_SIMPLE );
            const visitor = new RecursionDetectionVisitor();
            const type = modelManager.getType('recursive@1.0.0.Factory');
            const result = type.accept(visitor, {stack: []});
            expect(result).equal(true);
        });

        it('should detect simple recursive model 3', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_RECURSIVE_SIMPLE );
            const visitor = new RecursionDetectionVisitor();
            const type = modelManager.getType('recursive@1.0.0.Address');
            const result = type.accept(visitor, {stack: []});
            expect(result).equal(true);
        });

        it('should reference types for simple model', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_SIMPLE );
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.MyRequest'});
            expect(schema.properties.money.$ref).equal('#/definitions/test@1.0.0.Money');
        });

        it('should handle multiple model files', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_SIMPLE );
            modelManager.addCTOModel( MODEL_SIMPLE_2 );
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {rootType: 'test@1.0.0.MyRequest' });
            // console.log(JSON.stringify(schema, null, 2));
            expect(schema.definitions['test@1.0.0.Money']).to.not.be.undefined;
            expect(schema.definitions['test2@1.0.0.Vehicle']).to.not.be.undefined;
            expect(schema.title).equal('MyRequest');
        });

        it('should generate regex and bounds', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_BOUNDS );
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.Test'});
            expect(schema.properties.myString.pattern).equal('abc.*');
        });

        it('should inline types for simple model', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_SIMPLE );
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.MyRequest', inlineTypes: true});
            expect(schema.properties.money.$ref).to.be.undefined;
            expect(schema.properties.money.title).equal('Money');
        });

        it('should use format uuid if relationship identifier is UUID type', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( UUID_SCALAR );
            modelManager.addCTOModel( MODEL_RELATIONSHIP_SIMPLE );
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.SomeOtherThing', inlineTypes: true});
            expect(schema.properties.intField.$ref).to.be.undefined;
            expect(schema.properties.otherThingId.$ref).to.be.undefined;
            expect(schema.properties.otherThingId.type).equal('string');
            expect(schema.properties.otherThingId.format).equal('uuid');
        });

        it('should use format uuid for scalar uuid data type', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( UUID_SCALAR );
            modelManager.addCTOModel( MODEL_SIMPLE3 );
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.OtherThing'});
            expect(schema.properties.id.$ref).to.be.undefined;
            expect(schema.properties.id.type).equal('string');
            expect(schema.properties.id.format).equal('uuid');
            expect(schema.properties.someId.type).equal('string');
            expect(schema.properties.someId.format).to.be.undefined;
        });

        it('should emit non-empty enum arrays and compile with Ajv', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_NON_EMPTY_ENUMS);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {});

            const enumDefinitions = Object.entries(schema.definitions)
                .filter(([, definition]) => Array.isArray(definition.enum));

            expect(enumDefinitions.length).to.equal(2);

            enumDefinitions.forEach(([fqn, definition]) => {
                expect(
                    definition.enum,
                    `${fqn} must declare at least one enum value`
                ).to.have.lengthOf.at.least(1);
                definition.enum.forEach((value, index) => {
                    expect(
                        value,
                        `${fqn} enum[${index}] must not be null or undefined`
                    ).to.not.be.oneOf([null, undefined]);
                });
            });

            expect(schema.definitions['test@1.0.0.Level'].enum).to.include('NONE');
            expect(schema.definitions['test@1.0.0.Role'].enum).to.include('ADMIN', 'USER');

            const ajv = new Ajv({ strict: false });
            ajv.compile(schema);

            // maps are handled inline on fields; visiting a map type alone does nothing
            expect(visitor.visit(modelManager.getType('test@1.0.0.Tags'), {})).to.be.undefined;
        });

        it('should translate empty enums to valid JSON Schema and compile with Ajv', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_EMPTY_ENUM);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {});

            const level = schema.definitions['test@1.0.0.Level'];
            expect(level.enum).to.be.undefined;
            expect(level.not).to.deep.equal({});

            const ajv = new Ajv({ strict: false });
            ajv.compile(schema);
        });

        it('should generate for Map of type <String, String>', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_MAP_STRING );
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.Foo'});
            expect(schema.properties.dictionary.schema.title).equal('Dictionary');
            expect(schema.properties.dictionary.schema.description).equal('An instance of test@1.0.0.Dictionary');
            expect(schema.properties.dictionary.schema.type).equal('object');
            expect(schema.properties.dictionary.schema.propertyNames.type).equal('string');
            expect(schema.properties.dictionary.schema.additionalProperties.type).equal('string');
        });


        it('should generate for Map of type <String, Person>', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_MAP_COMPLEX );
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.Foo'});
            expect(schema.properties.dictionary.schema.title).equal('Dictionary');
            expect(schema.properties.dictionary.schema.description).equal('An instance of test@1.0.0.Dictionary');
            expect(schema.properties.dictionary.schema.type).equal('object');
            expect(schema.properties.dictionary.schema.propertyNames.type).equal('string');
            expect(schema.properties.dictionary.schema.additionalProperties.$ref).equal('#/definitions/test@1.0.0.Person');
        });

        it('should generate for Map of type <String, Double>', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_MAP_NUMBER );
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.Foo'});
            expect(schema.properties.dictionary.schema.title).equal('Dictionary');
            expect(schema.properties.dictionary.schema.description).equal('An instance of test@1.0.0.Dictionary');
            expect(schema.properties.dictionary.schema.type).equal('object');
            expect(schema.properties.dictionary.schema.propertyNames.type).equal('string');
            expect(schema.properties.dictionary.schema.additionalProperties.type).equal('number');
        });


        it('should generate for Map of type <String, Boolean>', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_MAP_BOOLEAN );
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.Foo'});
            expect(schema.properties.dictionary.schema.title).equal('Dictionary');
            expect(schema.properties.dictionary.schema.description).equal('An instance of test@1.0.0.Dictionary');
            expect(schema.properties.dictionary.schema.type).equal('object');
            expect(schema.properties.dictionary.schema.propertyNames.type).equal('string');
            expect(schema.properties.dictionary.schema.additionalProperties.type).equal('boolean');
        });

        it('should use min max length for string fields when length validator is configured', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(fs.readFileSync(path.resolve(__dirname, '../data/model/stringlength.cto'), 'utf8'), 'stringlength.cto');
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'org.acme@1.2.3.SampleModel'});
            expect(schema.properties.stringLengthWithRegex.type).equal('string');
            expect(schema.properties.stringLengthWithRegex.pattern).to.not.be.undefined;
            expect(schema.properties.stringLengthWithRegex.minLength).equal(1);
            expect(schema.properties.stringLengthWithRegex.maxLength).equal(10);

            expect(schema.properties.stringWithMinLength.type).equal('string');
            expect(schema.properties.stringWithMinLength.minLength).equal(1);
            expect(schema.properties.stringWithMinLength.maxLength).to.be.undefined;

            expect(schema.properties.stringWithMaxLength.type).equal('string');
            expect(schema.properties.stringWithMaxLength.minLength).to.be.undefined;
            expect(schema.properties.stringWithMaxLength.maxLength).equal(10);

            expect(schema.properties.stringWithSameMinMaxLength.type).equal('string');
            expect(schema.properties.stringWithSameMinMaxLength.minLength).equal(10);
            expect(schema.properties.stringWithSameMinMaxLength.maxLength).equal(10);
        });

        it('should use min max length for scalar string fields when length validator is configured', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            scalar ScalarStringLengthWithRegex extends String regex=/^[^?/:<>|]*$/ length=[1,10]
            scalar ScalarStringWithMinLength extends String length=[1,]
            scalar ScalarStringWithMaxLength extends String length=[,10]
            scalar ScalarStringWithSameMinMaxLength extends String length=[10,10]

            concept SampleModel {
                o ScalarStringLengthWithRegex scalarStringLengthWithRegex
                o ScalarStringWithMinLength scalarStringWithMinLength
                o ScalarStringWithMaxLength scalarStringWithMaxLength
                o ScalarStringWithSameMinMaxLength scalarStringWithSameMinMaxLength
            }
            `);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'org.acme@1.2.3.SampleModel'});
            expect(schema.properties.scalarStringLengthWithRegex.type).equal('string');
            expect(schema.properties.scalarStringLengthWithRegex.pattern).to.not.be.undefined;
            expect(schema.properties.scalarStringLengthWithRegex.minLength).equal(1);
            expect(schema.properties.scalarStringLengthWithRegex.maxLength).equal(10);

            expect(schema.properties.scalarStringWithMinLength.type).equal('string');
            expect(schema.properties.scalarStringWithMinLength.minLength).equal(1);
            expect(schema.properties.scalarStringWithMinLength.maxLength).to.be.undefined;

            expect(schema.properties.scalarStringWithMaxLength.type).equal('string');
            expect(schema.properties.scalarStringWithMaxLength.minLength).to.be.undefined;
            expect(schema.properties.scalarStringWithMaxLength.maxLength).equal(10);

            expect(schema.properties.scalarStringWithSameMinMaxLength.type).equal('string');
            expect(schema.properties.scalarStringWithSameMinMaxLength.minLength).equal(10);
            expect(schema.properties.scalarStringWithSameMinMaxLength.maxLength).equal(10);
        });

        it('should write to disk', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_SIMPLE );
            const visitor = new JSONSchemaVisitor();
            const fileWriter = new FileWriter('./output');
            modelManager.accept(visitor, { fileWriter, rootType: 'test@1.0.0.MyRequest', inlineTypes: true});
            const contents = JSON.parse(fs.readFileSync( path.join('./output', 'test@1.0.0.MyRequest.json'), 'utf-8' ));
            expect(contents.title).equal('MyRequest');
        });

        it('should only return definitions', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_SIMPLE );
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {});
            expect(schema.title).to.be.undefined;
        });

        it('should detect complex recursive model', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_RECURSIVE_COMPLEX );
            const visitor = new RecursionDetectionVisitor();
            const type = modelManager.getType('org.accordproject.ergo.monitor@1.0.0.Monitor');
            const result = type.accept(visitor, {stack: []});
            expect(result).equal(true);
        });

        it('should generate JSON schema for recursive schema with decorators and validators', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_RECURSIVE_COMPLEX );

            const visitor = new JSONSchemaVisitor();
            const monitorSchema = modelManager.accept(visitor, { rootType: 'org.accordproject.ergo.monitor@1.0.0.Monitor'});
            expect(monitorSchema.title).equal('Monitor');

            const phaseSchema = modelManager.accept(visitor, { rootType: 'org.accordproject.ergo.monitor@1.0.0.Phase'});
            expect(phaseSchema.title).equal('Phase');

            // check that the generated schema validates a valid instance
            const instance =
            {
                '$class' : 'org.accordproject.ergo.monitor@1.0.0.Monitor',
                'phases' : [
                    {
                        '$class' : 'org.accordproject.ergo.monitor@1.0.0.Phase',
                        'name' : 'abcde',
                        'single' : 10.5,
                        'total' : 51,
                        'test' : 10,
                        'cummulative' : 100,
                        'subphases' : [],
                        'myBoolean' : true,
                        'myDateTime' : '2011-10-05T14:48:00.000Z',
                        'myColor' : 'RED',
                        'myCar' : {
                            '$class' : 'org.accordproject.ergo.monitor@1.0.0.Car',
                            'vin' : '123'
                        },
                        'friends' : ['ann', 'isaac']
                    }
                ]
            };

            const ajv = new Ajv({ strict: false });
            expect( ajv.validate(monitorSchema, instance)).equals(true);
        });

        it('should generate JSON schema for simple schema', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_SIMPLE );

            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.MyRequest'});
            expect(schema.title).equal('MyRequest');

            // check that the generated schema validates a valid instance
            const instance =
          {
              $class : 'test@1.0.0.MyRequest',
              id: '001',
              age : 10,
              name: 'Dan',
              color: 'RED',
              money : {
                  $class : 'test@1.0.0.Money',
                  value: 100.5,
                  currencyCode: 'GBP'
              },
              email: 'hello@example.com',
              date: new Date().toISOString(),
          };

            const ajv = new Ajv({ strict: false });
            expect( ajv.validate(schema, instance)).equals(true);
        });
    });

    describe('collection size validators', () => {
        const MODEL_COLLECTION_SIZE = `
namespace test@1.0.0

participant Person identified by id {
    o String id
}

concept Test {
    o String[] tagsBoth size=[1,10]
    o String[] tagsMinOnly size=[2,]
    o String[] tagsMaxOnly size=[,5]
    o Integer[] numbers size=[0,100]
    --> Person[] friends size=[1,50]
}
`;

        it('should generate minProperties/maxProperties for map fields with size validators', () => {
            const MODEL_MAP_SIZE = `
namespace test@1.0.0

map Labels {
    o String
    o String
}

concept Test {
    o Labels both size=[1,20]
    o Labels minOnly size=[3,]
    o Labels maxOnly size=[,10]
}
`;
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_MAP_SIZE);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.Test' });

            expect(schema.properties.both.schema.minProperties).equal(1);
            expect(schema.properties.both.schema.maxProperties).equal(20);
            expect(schema.properties.both.schema.type).equal('object');

            expect(schema.properties.minOnly.schema.minProperties).equal(3);
            expect(schema.properties.minOnly.schema).to.not.have.property('maxProperties');

            expect(schema.properties.maxOnly.schema).to.not.have.property('minProperties');
            expect(schema.properties.maxOnly.schema.maxProperties).equal(10);
        });

        it('should generate minItems/maxItems for array fields with size validators', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_COLLECTION_SIZE);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.Test' });

            expect(schema.properties.tagsBoth.type).equal('array');
            expect(schema.properties.tagsBoth.minItems).equal(1);
            expect(schema.properties.tagsBoth.maxItems).equal(10);

            expect(schema.properties.tagsMinOnly.type).equal('array');
            expect(schema.properties.tagsMinOnly.minItems).equal(2);
            expect(schema.properties.tagsMinOnly).to.not.have.property('maxItems');

            expect(schema.properties.tagsMaxOnly.type).equal('array');
            expect(schema.properties.tagsMaxOnly).to.not.have.property('minItems');
            expect(schema.properties.tagsMaxOnly.maxItems).equal(5);

            expect(schema.properties.numbers.type).equal('array');
            expect(schema.properties.numbers.minItems).equal(0);
            expect(schema.properties.numbers.maxItems).equal(100);

            expect(schema.properties.friends.type).equal('array');
            expect(schema.properties.friends.minItems).equal(1);
            expect(schema.properties.friends.maxItems).equal(50);
        });

        it('should generate minItems/maxItems for relationship arrays with size validators', () => {
            const MODEL_REL_SIZE = `
namespace test@1.0.0

participant Person identified by id {
    o String id
}

concept Test {
    --> Person[] both size=[1,50]
    --> Person[] minOnly size=[2,]
    --> Person[] maxOnly size=[,10]
}
`;
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_REL_SIZE);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.Test' });

            expect(schema.properties.both.minItems).equal(1);
            expect(schema.properties.both.maxItems).equal(50);

            expect(schema.properties.minOnly.minItems).equal(2);
            expect(schema.properties.minOnly).to.not.have.property('maxItems');

            expect(schema.properties.maxOnly).to.not.have.property('minItems');
            expect(schema.properties.maxOnly.maxItems).equal(10);
        });

        it('should validate instances against collection size constraints', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_COLLECTION_SIZE);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test@1.0.0.Test' });

            const ajv = new Ajv({ strict: false });
            const validate = ajv.compile(schema);

            const valid = {
                $class: 'test@1.0.0.Test',
                tagsBoth: ['a'],
                tagsMinOnly: ['a', 'b'],
                tagsMaxOnly: ['a'],
                numbers: [1, 2, 3],
                friends: ['resource:test@1.0.0.Person#p1']
            };
            expect(validate(valid)).equals(true);

            const invalid = {
                $class: 'test@1.0.0.Test',
                tagsBoth: [],
                tagsMinOnly: ['a', 'b'],
                tagsMaxOnly: ['a'],
                numbers: [1],
                friends: ['resource:test@1.0.0.Person#p1']
            };
            expect(validate(invalid)).equals(false);
        });
    });

    describe('options', () => {
        const MODEL_WITH_DEFAULTS = `
namespace test.options@1.0.0

concept Account {
  o String name
  o String currency default="USD"
  o Integer balance default=0
  o Boolean active default=true
}
`;

        it('emits $class by default (backward compatible)', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DEFAULTS);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test.options@1.0.0.Account' });
            expect(schema.properties.$class).to.not.be.undefined;
            expect(schema.properties.$class.type).to.equal('string');
            expect(schema.required).to.include('$class');
        });

        it('suppresses $class property and its required entry when includeTypeTag is false', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DEFAULTS);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {
                rootType: 'test.options@1.0.0.Account',
                includeTypeTag: false,
            });
            expect(schema.properties.$class).to.be.undefined;
            expect(schema.required).to.not.include('$class');
            // other fields still present and required as usual
            expect(schema.properties.name).to.not.be.undefined;
            expect(schema.required).to.include('name');
        });

        it('still includes $class when includeTypeTag is true (explicit default)', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DEFAULTS);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {
                rootType: 'test.options@1.0.0.Account',
                includeTypeTag: true,
            });
            expect(schema.properties.$class).to.not.be.undefined;
            expect(schema.required).to.include('$class');
        });

        it('marks defaulted properties as required by default (backward compatible)', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DEFAULTS);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, { rootType: 'test.options@1.0.0.Account' });
            expect(schema.required).to.include('name');
            expect(schema.required).to.include('currency');
            expect(schema.required).to.include('balance');
            expect(schema.required).to.include('active');
        });

        it('excludes defaulted properties from required when defaultsAreOptional is true', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DEFAULTS);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {
                rootType: 'test.options@1.0.0.Account',
                defaultsAreOptional: true,
            });
            // `name` has no default, stays required
            expect(schema.required).to.include('name');
            // `currency`, `balance`, `active` all have defaults, move off required
            expect(schema.required).to.not.include('currency');
            expect(schema.required).to.not.include('balance');
            expect(schema.required).to.not.include('active');
            // the properties themselves still exist
            expect(schema.properties.currency.default).to.equal('USD');
            expect(schema.properties.balance.default).to.equal(0);
            expect(schema.properties.active.default).to.equal(true);
        });

        it('excludes $class from required when defaultsAreOptional is true (since $class carries an implicit default)', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DEFAULTS);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {
                rootType: 'test.options@1.0.0.Account',
                defaultsAreOptional: true,
            });
            // $class property still emitted (includeTypeTag untouched)
            expect(schema.properties.$class).to.not.be.undefined;
            // but no longer in required, since its default is the FQN itself
            expect(schema.required).to.not.include('$class');
        });

        it('honors both options together', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DEFAULTS);
            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {
                rootType: 'test.options@1.0.0.Account',
                includeTypeTag: false,
                defaultsAreOptional: true,
            });
            expect(schema.properties.$class).to.be.undefined;
            expect(schema.required).to.not.include('$class');
            expect(schema.required).to.include('name');
            expect(schema.required).to.not.include('currency');
            expect(schema.required).to.not.include('balance');
            expect(schema.required).to.not.include('active');
        });
        it('does not emit additionalProperties by default', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DEFAULTS);
            const visitor = new JSONSchemaVisitor();

            const schema = modelManager.accept(visitor, {
                rootType: 'test.options@1.0.0.Account',
            });

            expect(schema).to.not.have.property('additionalProperties');
        });
        it('does not emit additionalProperties when the option is false', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DEFAULTS);
            const visitor = new JSONSchemaVisitor();

            const schema = modelManager.accept(visitor, {
                rootType: 'test.options@1.0.0.Account',
                additionalPropertiesFalse: false,
            });

            expect(schema).to.not.have.property('additionalProperties');
        });
        it('emits additionalProperties false when the option is true', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DEFAULTS);
            const visitor = new JSONSchemaVisitor();

            const schema = modelManager.accept(visitor, {
                rootType: 'test.options@1.0.0.Account',
                additionalPropertiesFalse: true,
            });

            expect(schema.additionalProperties).to.equal(false);
            expect(
                schema.definitions['test.options@1.0.0.Account'].additionalProperties
            ).to.equal(false);
        });
        it('emits additionalProperties false on nested inline objects', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_SIMPLE);
            const visitor = new JSONSchemaVisitor();

            const schema = modelManager.accept(visitor, {
                rootType: 'test@1.0.0.MyRequest',
                inlineTypes: true,
                additionalPropertiesFalse: true,
            });

            expect(schema.additionalProperties).to.equal(false);
            expect(schema.properties.money.additionalProperties).to.equal(false);
            expect(schema.properties.money.$ref).to.be.undefined;
        });
        it('preserves map value schemas when additionalPropertiesFalse is true', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_MAP_STRING);
            const visitor = new JSONSchemaVisitor();

            const schema = modelManager.accept(visitor, {
                rootType: 'test@1.0.0.Foo',
                additionalPropertiesFalse: true,
            });

            expect(schema.additionalProperties).to.equal(false);
            expect(
                schema.properties.dictionary.schema.additionalProperties
            ).to.deep.equal({ type: 'string' });
        });
        it('emits additionalProperties false on deeply nested objects and array items', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`
                namespace test.nested@1.0.0

                concept Address {
                    o String city
                }

                concept Person {
                    o Address address
                }

                concept Company {
                    o Person[] employees
                }
            `);

            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {
                rootType: 'test.nested@1.0.0.Company',
                inlineTypes: true,
                additionalPropertiesFalse: true,
            });

            expect(schema.additionalProperties).to.equal(false);

            const employees = schema.properties.employees;

            expect(employees.type).to.equal('array');
            expect(employees).to.not.have.property('additionalProperties');
            expect(employees.items.additionalProperties).to.equal(false);
            expect(
                employees.items.properties.address.additionalProperties
            ).to.equal(false);
        });
        it('emits additionalProperties false for different class declarations', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`
                namespace test.classes@1.0.0

                concept Details {
                    o String name
                }

                asset Product identified by id {
                    o String id
                }

                transaction Purchase {
                    o String productId
                }

                event Purchased {
                    o String productId
                }
            `);

            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {
                additionalPropertiesFalse: true,
            });

            ['Details', 'Product', 'Purchase', 'Purchased'].forEach((name) => {
                expect(
                    schema.definitions[`test.classes@1.0.0.${name}`].additionalProperties
                ).to.equal(false);
            });
        });
        it('rejects unexpected properties when additionalPropertiesFalse is true', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DEFAULTS);
            const visitor = new JSONSchemaVisitor();

            const schema = modelManager.accept(visitor, {
                rootType: 'test.options@1.0.0.Account',
                additionalPropertiesFalse: true,
            });

            const ajv = new Ajv({ strict: false });
            const validate = ajv.compile(schema);

            const valid = {
                $class: 'test.options@1.0.0.Account',
                name: 'Alice',
                currency: 'USD',
                balance: 100,
                active: true,
            };

            expect(validate(valid)).to.equal(true);

            const invalid = {
                ...valid,
                unexpectedProperty: 'not allowed',
            };

            expect(validate(invalid)).to.equal(false);
        });
        it('includes timestamp in closed transaction and event schemas', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`
                namespace test.system@1.0.0

                transaction Purchase {
                    o String productId
                }

                event Purchased {
                    o String productId
                }
            `);

            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {
                additionalPropertiesFalse: true,
            });

            ['Purchase', 'Purchased'].forEach((name) => {
                const definition =
                    schema.definitions[`test.system@1.0.0.${name}`];

                expect(definition.additionalProperties).to.equal(false);
                expect(definition.properties).to.have.property('$timestamp');
                expect(definition.properties.$timestamp.type).to.equal('string');
            });
        });
        it('preserves system property filtering by default', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`
                namespace test.system@1.0.0

                transaction Purchase {
                    o String productId
                }
            `);

            const visitor = new JSONSchemaVisitor();

            [undefined, false].forEach((option) => {
                const schema = modelManager.accept(visitor, {
                    rootType: 'test.system@1.0.0.Purchase',
                    additionalPropertiesFalse: option,
                });

                expect(schema.properties).to.not.have.property('$timestamp');
                expect(schema.properties).to.not.have.property('$identifier');
                expect(schema).to.not.have.property('additionalProperties');
            });
        });
        it('does not add a system identifier to explicitly identified concepts', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`
                namespace test.system@1.0.0

                concept Product identified by productId {
                    o String productId
                    o String name
                }
            `);

            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {
                rootType: 'test.system@1.0.0.Product',
                additionalPropertiesFalse: true,
            });

            expect(schema.properties).to.have.property('productId');
            expect(schema.properties).to.not.have.property('$identifier');
            expect(schema.properties).to.not.have.property('$timestamp');
            expect(schema.required).to.include('productId');
        });
        it('includes system identifiers in closed schemas for system identified concepts', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`
                namespace test.system@1.0.0

                concept Product identified {
                    o String name
                }
            `);

            const visitor = new JSONSchemaVisitor();
            const schema = modelManager.accept(visitor, {
                rootType: 'test.system@1.0.0.Product',
                additionalPropertiesFalse: true,
            });

            expect(schema.additionalProperties).to.equal(false);
            expect(schema.properties).to.have.property('$identifier');
            expect(schema.properties.$identifier.type).to.equal('string');
            expect(schema.required).to.include('$identifier');

            const ajv = new Ajv({ strict: false });
            const validate = ajv.compile(schema);

            const valid = {
                $class: 'test.system@1.0.0.Product',
                $identifier: 'P001',
                name: 'Laptop',
            };

            expect(validate(valid)).to.equal(true);

            expect(validate({
                ...valid,
                unexpected: 'value',
            })).to.equal(false);

            expect(validate({
                ...valid,
                $unknown: 'value',
            })).to.equal(false);

            expect(validate({
                $class: 'test.system@1.0.0.Product',
                name: 'Laptop',
            })).to.equal(false);
        });
        it('validates serialized Concerto objects against closed schemas', () => {
            const modelManager = new ModelManager();

            modelManager.addCTOModel(`
                namespace test.system@1.0.0

                concept ExplicitProduct identified by productId {
                    o String productId
                    o String name
                }

                concept SystemProduct identified {
                    o String name
                }

                transaction Purchase {
                    o String productId
                }

                event Purchased {
                    o String productId
                }
                asset Vehicle identified by vin {
                    o String vin
                }

                participant Customer identified by customerId {
                    o String customerId
                }
            `);

            const factory = new Factory(modelManager);
            const serializer = new Serializer(factory, modelManager);

            const samples = [
                {
                    $class: 'test.system@1.0.0.ExplicitProduct',
                    productId: 'P001',
                    name: 'Laptop',
                },
                {
                    $class: 'test.system@1.0.0.SystemProduct',
                    $identifier: 'P002',
                    name: 'Phone',
                },
                {
                    $class: 'test.system@1.0.0.Purchase',
                    productId: 'P001',
                    $timestamp: '2026-01-01T10:00:00Z',
                },
                {
                    $class: 'test.system@1.0.0.Purchased',
                    productId: 'P001',
                    $timestamp: '2026-01-01T10:00:00Z',
                },
                {
                    $class: 'test.system@1.0.0.Vehicle',
                    vin: 'V001',
                },
                {
                    $class: 'test.system@1.0.0.Customer',
                    customerId: 'C001',
                },
            ];

            samples.forEach((sample) => {
                const visitor = new JSONSchemaVisitor();

                const schema = modelManager.accept(visitor, {
                    rootType: sample.$class,
                    additionalPropertiesFalse: true,
                });

                const resource = serializer.fromJSON(sample);
                const serialized = serializer.toJSON(resource);
                if (sample.vin || sample.customerId) {
                    expect(serialized.$identifier)
                        .to.equal(sample.vin || sample.customerId);
                }

                const ajv = new Ajv({ strict: false });
                const validate = ajv.compile(schema);

                expect(validate(serialized)).to.equal(true);

                expect(validate({
                    ...serialized,
                    unexpected: 'value',
                })).to.equal(false);
            });
        });
    });
});
