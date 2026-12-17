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

const chai = require('chai');
chai.should();
const sinon = require('sinon');
const { buildSchema } = require('graphql');

const GraphQLVisitor = require('../../../../lib/codegen/fromcto/graphql/graphqlvisitor.js');

const ModelFile = require('@accordproject/concerto-core').ModelFile;
const ModelManager = require('@accordproject/concerto-core').ModelManager;
const ClassDeclaration = require('@accordproject/concerto-core').ClassDeclaration;
const MapDeclaration = require('@accordproject/concerto-core').MapDeclaration;
const EnumValueDeclaration = require('@accordproject/concerto-core').EnumValueDeclaration;
const Field = require('@accordproject/concerto-core').Field;
const RelationshipDeclaration = require('@accordproject/concerto-core').RelationshipDeclaration;
const FileWriter = require('@accordproject/concerto-util').FileWriter;
const { ModelUtil } = require('@accordproject/concerto-core');

let sandbox = sinon.createSandbox();

const MODEL_WITH_DECORATORS = `
namespace test@1.0.0

concept Address {
}

participant Owner {
}

@single
asset Vehicle {
  @single
  o String model
  @role( "boolean", true, "string", "value", "int", 1, "float", 3.14, "ref", Address, 'arrayRef', Address[] )
  o String make
  o Integer age
  o Double price
  o Boolean secondHand
  o String color optional
  --> Owner owner
  --> Owner previousOwner optional
}
`;

describe('GraphQLVisitor', function () {
    let graphQLVisitor;
    let mockFileWriter;
    beforeEach(() => {
        graphQLVisitor = new GraphQLVisitor();
        mockFileWriter = sinon.createStubInstance(FileWriter);
    });

    describe('visit', () => {
        let param;
        beforeEach(() => {
            param = {
                property1: 'value1'
            };
        });

        it('should call visitModelManager for a ModelManager', () => {
            let thing = sinon.createStubInstance(ModelManager);
            thing.isModelManager.returns(true);
            let mockSpecialVisit = sinon.stub(graphQLVisitor, 'visitModelManager');
            mockSpecialVisit.returns('Duck');

            graphQLVisitor.visit(thing, param).should.deep.equal('Duck');
            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should call visitModelFile for a ModelFile', () => {
            let thing = sinon.createStubInstance(ModelFile);
            thing.isModelFile.returns(true);
            let mockSpecialVisit = sinon.stub(graphQLVisitor, 'visitModelFile');
            mockSpecialVisit.returns('Duck');

            graphQLVisitor.visit(thing, param).should.deep.equal('Duck');
            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitClassDeclaration for a ClassDeclaration', () => {
            let thing = sinon.createStubInstance(ClassDeclaration);
            thing.isClassDeclaration.returns(true);
            let mockSpecialVisit = sinon.stub(graphQLVisitor, 'visitClassDeclaration');
            mockSpecialVisit.returns('Duck');

            graphQLVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitField for a Field', () => {
            let thing = sinon.createStubInstance(Field);
            thing.isField.returns(true);
            let mockSpecialVisit = sinon.stub(graphQLVisitor, 'visitField');
            mockSpecialVisit.returns('Duck');

            graphQLVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitRelationship for a RelationshipDeclaration', () => {
            let thing = sinon.createStubInstance(RelationshipDeclaration);
            thing.isRelationship.returns(true);
            let mockSpecialVisit = sinon.stub(graphQLVisitor, 'visitRelationship');
            mockSpecialVisit.returns('Duck');

            graphQLVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitEnumValueDeclaration for a EnumValueDeclaration', () => {
            let thing = sinon.createStubInstance(EnumValueDeclaration);
            thing.isEnumValue.returns(true);
            let mockSpecialVisit = sinon.stub(graphQLVisitor, 'visitEnumValueDeclaration');
            mockSpecialVisit.returns('Duck');

            graphQLVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should throw an error when an unrecognised type is supplied', () => {
            let thing = 'Something of unrecognised type';

            (() => {
                graphQLVisitor.visit(thing, param);
            }).should.throw('Unrecognised type: string, value: \'Something of unrecognised type\'');
        });
    });

    describe('visitModelManager', () => {

        it('should write to the model.gql file and call accept for each model file', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let acceptSpy = sinon.spy();
            let mockModelManagerDefinition = sinon.createStubInstance(ModelManager);
            mockModelManagerDefinition.isModelManager.returns(true);
            mockModelManagerDefinition.getModelFiles.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            graphQLVisitor.visitModelManager(mockModelManagerDefinition, param);
            param.fileWriter.openFile.withArgs('model.gql').calledOnce.should.be.ok;
            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.closeFile.calledOnce.should.be.ok;
            acceptSpy.withArgs(graphQLVisitor, param).calledTwice.should.be.ok;
        });
    });

    describe('visitModelFile', () => {
        let param;

        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };
        });

        it('should visit all declaration in a model file', () => {
            let acceptSpy = sinon.spy();
            let mockModelFileDefinition = sinon.createStubInstance(ModelFile);
            mockModelFileDefinition.isModelFile.returns(true);
            mockModelFileDefinition.getNamespace.returns;
            mockModelFileDefinition.getAllDeclarations.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            graphQLVisitor.visitModelFile(mockModelFileDefinition, param);
            acceptSpy.withArgs(graphQLVisitor, param).calledTwice.should.be.ok;
        });
    });

    describe('visitClassDeclaration', () => {
        it('should write the class declaration for a class', () => {
            let acceptSpy = sinon.spy();

            let param = {
                fileWriter: mockFileWriter
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getName.returns('Person');
            mockClassDeclaration.getFullyQualifiedName.returns('org.acme.Person');
            mockClassDeclaration.getProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            graphQLVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(2);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'type Person {']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '}']);

            acceptSpy.withArgs(graphQLVisitor, param).calledTwice.should.be.ok;
        });

        it('should write the class declaration for an enum', () => {
            let acceptSpy = sinon.spy();

            let param = {
                fileWriter: mockFileWriter
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getName.returns('Size');
            mockClassDeclaration.isEnum.returns(true);
            mockClassDeclaration.getFullyQualifiedName.returns('org.acme.Size');
            mockClassDeclaration.getProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            graphQLVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(2);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'enum Size {']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '}']);

            acceptSpy.withArgs(graphQLVisitor, param).calledTwice.should.be.ok;
        });

        it('should write a placeholder value for an enum with no values', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getName.returns('Level');
            mockClassDeclaration.isEnum.returns(true);
            mockClassDeclaration.getFullyQualifiedName.returns('org.acme.Level');
            mockClassDeclaration.getProperties.returns([]);

            graphQLVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(3);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'enum Level {']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, '_']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, '}']);
        });

        it('should write the class declaration for a class (namespaces)', () => {
            let acceptSpy = sinon.spy();

            let param = {
                fileWriter: mockFileWriter
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getName.returns('Person');
            mockClassDeclaration.getFullyQualifiedName.returns('org.acme.Person');
            mockClassDeclaration.getProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            graphQLVisitor = new GraphQLVisitor(true);
            graphQLVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(2);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'type org_acme_Person {']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '}']);

            acceptSpy.withArgs(graphQLVisitor, param).calledTwice.should.be.ok;
        });
    });

    describe('visitField', () => {
        it('should write a line for a field', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getType.returns('string');
            mockField.getName.returns('Bob');

            graphQLVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'Bob: string!').calledOnce.should.be.ok;
        });

        it('should write a line for a field (namespaces)', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getType.returns('org.acme.Person');
            mockField.getName.returns('Bob');
            mockField.getFullyQualifiedTypeName.returns('org.acme.Person');

            graphQLVisitor = new GraphQLVisitor(true);
            graphQLVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'Bob: org_acme_Person!').calledOnce.should.be.ok;
        });

        it('should write a line for a field thats an array', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getType.returns('string');
            mockField.getName.returns('Bob');
            mockField.isArray.returns(true);

            graphQLVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'Bob: [string]!').calledOnce.should.be.ok;
        });
    });

    describe('visitEnumValueDeclaration', () => {
        it('should write a line for a enum value', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockEnumValueDecl = sinon.createStubInstance(EnumValueDeclaration);
            mockEnumValueDecl.isEnumValue.returns(true);
            mockEnumValueDecl.getName.returns('Bob');

            graphQLVisitor.visitEnumValueDeclaration(mockEnumValueDecl, param);
            param.fileWriter.writeLine.withArgs(1, 'Bob').calledOnce.should.be.ok;
        });
    });

    describe('visitMapDeclaration', () => {
        it('should write a type for a Map', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            sandbox.stub(ModelUtil, 'isPrimitiveType').callsFake(() => {
                return true;
            });

            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            getKeyType.returns('String');
            getValueType.returns('String');
            mockMapDeclaration.getName.returns('map1');
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            graphQLVisitor.visitMapDeclaration(mockMapDeclaration, param);

            param.fileWriter.writeLine.withArgs(0, 'type map1 {').calledOnce.should.be.ok;
            param.fileWriter.writeLine.withArgs(1, 'key: String').calledOnce.should.be.ok;
            param.fileWriter.writeLine.withArgs(1, 'value: String').calledOnce.should.be.ok;
            param.fileWriter.writeLine.withArgs(0, '}').calledOnce.should.be.ok;

            sandbox.restore();
        });
    });

    describe('visitRelationship', () => {
        it('should write a line for a relationship', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockRelationship = sinon.createStubInstance(RelationshipDeclaration);
            mockRelationship.isRelationship.returns(true);
            mockRelationship.getType.returns('string');
            mockRelationship.getName.returns('Bob');

            graphQLVisitor.visitRelationship(mockRelationship, param);

            param.fileWriter.writeLine.withArgs(1, '+ string Bob');
        });

        it('should write a line for a relationship thats an array', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockRelationship = sinon.createStubInstance(RelationshipDeclaration);
            mockRelationship.isRelationship.returns(true);
            mockRelationship.getType.returns('string');
            mockRelationship.getName.returns('Bob');
            mockRelationship.isArray.returns(true);

            graphQLVisitor.visitRelationship(mockRelationship, param);

            param.fileWriter.writeLine.withArgs(1, '+ string Bob');
        });
    });

    describe('decorators', () => {
        it('should create directives for decorators', () => {
            let param = {
                fileWriter: mockFileWriter
            };
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL_WITH_DECORATORS);
            graphQLVisitor.visit(modelManager, param);
            param.fileWriter.writeBeforeLine.getCall(0).args.should.deep.equal([0, 'directive @single on OBJECT | FIELD_DEFINITION']);
            param.fileWriter.writeBeforeLine.getCall(1).args.should.deep.equal([0, `directive @role(boolean: Boolean
string: String
int: Int
float: Float
ref: String
arrayRef: String) on OBJECT | FIELD_DEFINITION`]);
        });
    });

    describe('names with $', () => {
        // $ is not legal in GraphQL names, whatever kind of element it is in
        const MODEL_WITH_DOLLARS = `
namespace test@1.0.0

enum Le$ve$l {
  o LO$W$X
}

concept Va$lue {
  o String x
}

map Look$Up$Map {
  o String
  o Va$lue
}

asset It$em identified by id {
  o String id
  o String some$field$name
  o Le$ve$l lev
  o Look$Up$Map lookup
  --> It$em par$ent$x optional
}
`;
        let previousMapType;
        before(() => {
            previousMapType = process.env.ENABLE_MAP_TYPE;
            process.env.ENABLE_MAP_TYPE = 'true';
        });
        after(() => {
            if (previousMapType === undefined) {
                delete process.env.ENABLE_MAP_TYPE;
            } else {
                process.env.ENABLE_MAP_TYPE = previousMapType;
            }
        });

        /**
         * Generates the GraphQL for a model.
         * @param {string} cto the Concerto model
         * @returns {string[]} the lines written by the visitor
         */
        const generate = (cto) => {
            const lines = [];
            const fileWriter = {
                openFile: () => {},
                closeFile: () => {},
                writeLine: (indent, line) => lines.push(line),
                writeBeforeLine: (indent, line) => lines.unshift(line),
            };
            const modelManager = new ModelManager();
            modelManager.addCTOModel(cto);
            graphQLVisitor.visit(modelManager, { fileWriter });
            return lines;
        };

        it('should replace every $ so that the generated GraphQL is valid', () => {
            const lines = generate(MODEL_WITH_DOLLARS);

            const sdl = lines.join('\n');
            // comments (e.g. the type of a relationship) keep the Concerto name
            lines.map((line) => line.split('#')[0]).join('\n').should.not.contain('$');
            sdl.should.contain('enum Le_ve_l {');
            sdl.should.contain('LO_W_X');
            sdl.should.contain('type Look_Up_Map {');
            sdl.should.contain('type It_em ');
            sdl.should.contain('some_field_name: String!');
            sdl.should.contain('par_ent_x: ID # It$em');
            // a map whose value is a declared type refers to it by its escaped name
            sdl.should.contain('type Va_lue {');
            sdl.should.contain('value: Va_lue');
            // graphql-js is the reference parser for GraphQL SDL
            (() => buildSchema(sdl)).should.not.throw();
        });

        it('should write a scalar map key with a $ in its name as the type it extends', () => {
            const lines = generate(`
namespace test@1.0.0

scalar Ke$y extends String

map Ke$yMap {
  o Ke$y
  o String
}

concept Holder {
  o Ke$yMap m
}
`);

            lines.should.include('type Ke_yMap {');
            lines.map((line) => line.trim()).should.include('key: String');
            lines.join('\n').should.not.contain('$');
            (() => buildSchema(lines.join('\n'))).should.not.throw();
        });

        it('should write the keys and values of maps as the types their scalars extend', () => {
            const lines = generate(`
namespace test@1.0.0

scalar SSN extends String
scalar Time extends DateTime
scalar Count extends Integer

map LoginTimes {
  o SSN
  o Time
}

map Counts {
  o String
  o Count
}

concept Holder {
  o LoginTimes logins
  o Counts counts
}
`);

            const trimmed = lines.map((line) => line.trim());
            trimmed.should.include('key: String');
            trimmed.should.include('value: DateTime');
            trimmed.should.include('value: Int');
            (() => buildSchema(lines.join('\n'))).should.not.throw();
        });

        it('should write an enum with no values that graphql-js accepts', () => {
            const lines = generate(`
namespace test@1.0.0

enum Level {}

concept Employee {
  o Level level
}
`);

            (() => buildSchema(lines.join('\n'))).should.not.throw();
        });
    });
});