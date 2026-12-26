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

const { expect } = require('chai');
const chai = require('chai');
chai.should();

const ModelManager = require('@accordproject/concerto-core').ModelManager;
const OpenApiVisitor = require('../../../../lib/codegen/fromcto/openapi/openapivisitor.js');

const MODEL_SIMPLE = `
namespace test@1.0.0

enum Color {
  o RED
  o GREEN
  o BLUE
}

scalar Email extends String

@resource
concept Person identified by email {
  o Email email
  o Color color
}
`;

const MODEL_CUSTOM = `
namespace test@1.0.0

enum Color {
  o RED
  o GREEN
  o BLUE
}

scalar Email extends String

@resource("chap", "peeps")
concept Person identified by email {
  o Email email
  o Color color
}
`;

const MODEL_DECORATED = `
namespace test@1.0.0

@Term("Colour")
enum Color {
  o RED
  o GREEN
}

concept Address {
  o String city
}

@resource
@Term("Person")
concept Person identified by email {
  o String email
  @Term("Age in years")
  o Integer age
  @Term("Home")
  o Address home
  @Term("Friends")
  --> Person[] friends
}
`;

const MODEL_BASE_TYPE = `
namespace test@1.0.0

asset Car identified by vin {
  o String vin
}

concept Garage {
  o Asset stored
}
`;

describe('OpenApi (samples)', function () {

    describe('samples', () => {
        it('should use custom properties default resource paths', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_SIMPLE );
            const visitor = new OpenApiVisitor();
            const spec = modelManager.accept(visitor, {
                openApiTitle: 'My Fancy API',
                openApiVersion: '0.0.1',
                openApiServers: [ {
                    url: 'https://org.acme/v1/rest'
                }
                ]
            });
            expect(spec.info.title).equal('My Fancy API');
            expect(spec.info.version).equal('0.0.1');
            spec.paths.should.have.property('/people');
            spec.servers.length.should.equal(1);
        });
        it('should use custom resource paths', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_CUSTOM );
            const visitor = new OpenApiVisitor();
            const spec = modelManager.accept(visitor);
            spec.paths.should.have.property('/peeps');
        });
        it('should write decorators under an x- extension key', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_DECORATED );
            const visitor = new OpenApiVisitor();
            const spec = modelManager.accept(visitor);
            const schemas = spec.components.schemas;
            const person = schemas['test@1.0.0.Person'];
            expect(schemas['test@1.0.0.Color']['x-concerto-decorators']).deep.equal({ Term: ['Colour'] });
            expect(person['x-concerto-decorators']).deep.equal({ resource: [], Term: ['Person'] });
            expect(person.properties.age['x-concerto-decorators']).deep.equal({ Term: ['Age in years'] });
            expect(person.properties.home['x-concerto-decorators']).deep.equal({ Term: ['Home'] });
            expect(person.properties.friends['x-concerto-decorators']).deep.equal({ Term: ['Friends'] });
            JSON.stringify(spec).should.not.contain('$decorators');
        });
        it('should not refer to a Concerto base type, which has no schema', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel( MODEL_BASE_TYPE );
            const visitor = new OpenApiVisitor();
            const spec = modelManager.accept(visitor);
            const garage = spec.components.schemas['test@1.0.0.Garage'];
            expect(garage.properties.stored).deep.equal({ $ref: '#/components/schemas/test@1.0.0.Car' });
        });
        it('should throw an error when an unrecognised type is supplied', () => {
            let thing = 'Something of unrecognised type';
            const visitor = new OpenApiVisitor();
            const param = {};
            (() => {
                visitor.visit(thing, param);
            }).should.throw(/Unrecognised/);
        });
    });
});
