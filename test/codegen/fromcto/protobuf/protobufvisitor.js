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
const { assert } = chai;
const sinon = require('sinon');
const fs = require('fs');
const path = require('path');

const ProtobufVisitor = require(
    '../../../../lib/codegen/fromcto/protobuf/protobufvisitor.js'
);

const ModelFile = require('@accordproject/concerto-core').ModelFile;
const ModelManager = require('@accordproject/concerto-core').ModelManager;
const ModelLoader = require('@accordproject/concerto-core').ModelLoader;
const AssetDeclaration = require('@accordproject/concerto-core').AssetDeclaration;
const ClassDeclaration = require('@accordproject/concerto-core').ClassDeclaration;
const MapDeclaration = require('@accordproject/concerto-core').MapDeclaration;
const EnumDeclaration = require('@accordproject/concerto-core').EnumDeclaration;
const EnumValueDeclaration = require('@accordproject/concerto-core').EnumValueDeclaration;
const Field = require('@accordproject/concerto-core').Field;
const RelationshipDeclaration = require('@accordproject/concerto-core').RelationshipDeclaration;
const TransactionDeclaration = require('@accordproject/concerto-core').TransactionDeclaration;
const FileWriter = require('@accordproject/concerto-util').FileWriter;
const { InMemoryWriter } = require('@accordproject/concerto-util');
const ModelUtil = require('@accordproject/concerto-core').ModelUtil;
let sandbox = sinon.createSandbox();


describe('ProtobufVisitor', function () {
    let protobufVisitor;
    let mockFileWriter;
    beforeEach(() => {
        protobufVisitor = new ProtobufVisitor();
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
            let mockSpecialVisit = sinon.stub(protobufVisitor, 'visitModelManager');
            mockSpecialVisit.returns('Duck');

            protobufVisitor.visit(thing, param).should.deep.equal('Duck');
            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should call visitModelFile for a ModelFile', () => {
            let thing = sinon.createStubInstance(ModelFile);
            thing.isModelFile.returns(true);
            let mockSpecialVisit = sinon.stub(protobufVisitor, 'visitModelFile');
            mockSpecialVisit.returns('Duck');

            protobufVisitor.visit(thing, param).should.deep.equal('Duck');
            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitClassDeclaration for a ClassDeclaration', () => {
            let thing = sinon.createStubInstance(ClassDeclaration);
            thing.isClassDeclaration.returns(true);
            let mockSpecialVisit = sinon.stub(protobufVisitor, 'visitClassDeclaration');
            mockSpecialVisit.returns('Duck');

            protobufVisitor.visit(thing, param).should.deep.equal('Duck');
            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitField for a Field', () => {
            let thing = sinon.createStubInstance(Field);
            thing.isField.returns(true);
            let mockSpecialVisit = sinon.stub(protobufVisitor, 'visitField');
            mockSpecialVisit.returns('Duck');

            protobufVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitRelationshipDeclaration for a RelationshipDeclaration', () => {
            let thing = sinon.createStubInstance(RelationshipDeclaration);
            thing.isRelationship.returns(true);
            let mockSpecialVisit = sinon.stub(protobufVisitor, 'visitRelationshipDeclaration');
            mockSpecialVisit.returns('Duck');

            protobufVisitor.visit(thing, param).should.deep.equal('Duck');
            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitEnumValueDeclaration for a EnumValueDeclaration', () => {
            let thing = sinon.createStubInstance(EnumValueDeclaration);
            thing.isEnumValue.returns(true);
            let mockSpecialVisit = sinon.stub(protobufVisitor, 'visitEnumValueDeclaration');
            mockSpecialVisit.returns('Duck');

            protobufVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });
        it('should throw an error when an unrecognised type is supplied', () => {
            let thing = 'Something of unrecognised type';

            (() => {
                protobufVisitor.visit(thing, param);
            }).should.throw('Unrecognised type: string, value: \'Something of unrecognised type\'');
        });
    });

    describe('createImportLineStrings', () => {
        it('should convert a Concerto import to a Proto3 import string', () => {
            protobufVisitor.createImportLineStrings([{
                namespace: 'org.accordproject.address@1.0.0'
            }]).should.deep.equal(['org.accordproject.address.v1_0_0.proto']);
        });

        it('should not import the Concerto system namespaces, which are not generated', () => {
            protobufVisitor.createImportLineStrings([
                { namespace: 'concerto@1.0.0' },
                { namespace: 'concerto.decorator@1.0.0' },
                { namespace: 'org.accordproject.address@1.0.0' },
            ]).should.deep.equal(['org.accordproject.address.v1_0_0.proto']);
        });
    });

    describe('types from other namespaces', () => {
        it('should qualify message, enum and map value types with the package of their namespace', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`namespace org.example.base@1.0.0
                concept Address { o String city }
                enum Color { o RED o BLUE }
                map Addresses { o String o Address }
                abstract concept Shape {}
                concept Circle extends Shape { o Double radius }`);
            modelManager.addCTOModel(`namespace org.example.app@1.0.0
                import org.example.base@1.0.0.{Address, Color, Addresses, Shape}
                concept Local { o String name }
                map Colors { o String o Color }
                concept Order {
                    o Address address
                    o Color color
                    o Shape shape
                    o Local local
                    o Addresses addresses
                    o Colors colors
                }`);
            const fileWriter = new InMemoryWriter();
            modelManager.accept(protobufVisitor, { fileWriter });
            const proto = fileWriter.getFilesInMemory().get('org.example.app.v1_0_0.proto');

            proto.should.contain('  org.example.base.v1_0_0.Address address = 1;');
            proto.should.contain('  map<string, org.example.base.v1_0_0.Address> addresses = 2;');
            proto.should.contain('  org.example.base.v1_0_0.Color color = 3;');
            proto.should.contain('  map<string, org.example.base.v1_0_0.Color> colors = 4;');
            proto.should.contain('  Local local = 5;');
            proto.should.contain('  org.example.base.v1_0_0._Subclasses_of_class_Shape shape = 6;');
        });

        it('should qualify the types of properties inherited from another namespace', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`namespace org.example.geo@1.0.0
                concept Point { o Double x }
                map Points { o String o Point }`);
            modelManager.addCTOModel(`namespace org.example.ids@1.0.0
                scalar Code extends String`);
            modelManager.addCTOModel(`namespace org.example.base@1.0.0
                import org.example.geo@1.0.0.{Point, Points}
                import org.example.ids@1.0.0.{Code}
                concept Address { o String city }
                map Addresses { o String o Address }
                concept Person {
                    o Code code
                    o Address home
                    o Addresses others
                    o Point location
                    o Points visited
                }`);
            modelManager.addCTOModel(`namespace org.example.app@1.0.0
                import org.example.base@1.0.0.{Person}
                concept Badge { o String code }
                concept Employee extends Person { o Badge badge }`);
            const fileWriter = new InMemoryWriter();
            modelManager.accept(protobufVisitor, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const proto = files.get('org.example.app.v1_0_0.proto');

            proto.should.contain(`message Employee {
  Badge badge = 1;
  string code = 2;
  org.example.base.v1_0_0.Address home = 3;
  org.example.geo.v1_0_0.Point location = 4;
  map<string, org.example.base.v1_0_0.Address> others = 5;
  map<string, org.example.geo.v1_0_0.Point> visited = 6;
}`);
            // app doesn't import geo itself, but the inherited properties use its types.
            proto.match(/import "org\.example\.geo\.v1_0_0\.proto";/g).should.have.length(1);
            proto.match(/import "org\.example\.base\.v1_0_0\.proto";/g).should.have.length(1);
            // Scalars are written as primitive types, so they need no import.
            proto.should.not.contain('org.example.ids');
            // In the namespace of the supertype itself the local types stay unqualified.
            files.get('org.example.base.v1_0_0.proto').should.contain('  Address home = 2;');
        });

        it('should import the namespace of the values of a map from another namespace', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`namespace org.example.geo@1.0.0
                concept Point { o Double x }`);
            modelManager.addCTOModel(`namespace org.example.base@1.0.0
                import org.example.geo@1.0.0.{Point}
                map Points { o String o Point }`);
            modelManager.addCTOModel(`namespace org.example.app@1.0.0
                import org.example.base@1.0.0.{Points}
                concept Trip { o Points stops }`);
            const fileWriter = new InMemoryWriter();
            modelManager.accept(protobufVisitor, { fileWriter });
            const proto = fileWriter.getFilesInMemory().get('org.example.app.v1_0_0.proto');

            proto.should.contain('  map<string, org.example.geo.v1_0_0.Point> stops = 1;');
            proto.should.contain('import "org.example.geo.v1_0_0.proto";');
        });
    });

    describe('visitModelFile', () => {
        it('should write an empty model file', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.getNamespace.returns('org.accordproject.address@1.0.0');
            mockModelFile.imports = [];
            mockModelFile.getAllDeclarations.returns([]);

            protobufVisitor.visitModelFile(mockModelFile, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(4);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'syntax = "proto3";\n']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, 'package org.accordproject.address.v1_0_0;\n']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'import "google/protobuf/timestamp.proto";']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([0, '']);
        });
    });

    describe('visitAssetDeclaration', () => {
        it('should write the class declaration for an asset', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockAssetDeclaration = sinon.createStubInstance(AssetDeclaration);
            mockAssetDeclaration.isAsset.returns(true);
            mockAssetDeclaration.getName.returns('Person');
            mockAssetDeclaration.modelFile = { declarations: [] };

            protobufVisitor.visitAssetDeclaration(mockAssetDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'message Person {}\n']);
        });

        it('should write the class declaration for an asset with a super type', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockAssetDeclaration = sinon.createStubInstance(AssetDeclaration);
            mockAssetDeclaration.isAsset.returns(true);
            mockAssetDeclaration.getName.returns('Person');
            mockAssetDeclaration.getSuperType.returns('org.acme.Human');
            mockAssetDeclaration.modelFile = { declarations: [] };

            protobufVisitor.visitAssetDeclaration(mockAssetDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'message Person {}\n']);
        });
    });

    describe('visitEnumDeclaration', () => {
        it('should write the class declaration for an enum', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockEnumDeclaration = sinon.createStubInstance(EnumDeclaration);
            mockEnumDeclaration.isEnum.returns(true);
            mockEnumDeclaration.name = 'Person';

            protobufVisitor.visitEnumDeclaration(mockEnumDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'enum Person {}\n']);
        });
    });

    describe('visitTransactionDeclaration', () => {
        it('should write the class declaration for a transaction', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockTransDeclaration = sinon.createStubInstance(TransactionDeclaration);
            mockTransDeclaration.isTransaction.returns(true);
            mockTransDeclaration.getFullyQualifiedName.returns('org.acme.Person');
            mockTransDeclaration.getName.returns('Person');
            mockTransDeclaration.modelFile = { declarations: [] };

            protobufVisitor.visitTransactionDeclaration(mockTransDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'message Person {}\n']);
        });

        it('should write the class declaration for a transaction with a super type', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockTransDeclaration = sinon.createStubInstance(TransactionDeclaration);
            mockTransDeclaration.isTransaction.returns(true);
            mockTransDeclaration.getName.returns('Person');
            mockTransDeclaration.getSuperType.returns('org.acme.Human');
            mockTransDeclaration.modelFile = { declarations: [] };

            protobufVisitor.visitTransactionDeclaration(mockTransDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'message Person {}\n']);
        });
    });

    describe('visitClassDeclaration', () => {
        it('should write the class declaration for a class', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getName.returns('Person');
            mockClassDeclaration.modelFile = { declarations: [] };

            protobufVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'message Person {}\n']);
        });

        it('should write the class declaration for a class with a super type', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getName.returns('Person');
            mockClassDeclaration.getSuperType.returns('org.acme.Human');
            mockClassDeclaration.modelFile = { declarations: [] };

            protobufVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'message Person {}\n']);
        });
    });

    describe('visitField', () => {
        before(() => {
            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return false;
            });
        });

        it('should return an object representing a Proto3 field coming from a Concerto String', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.isPrimitive.returns(true);
            mockField.getType.returns('String');
            mockField.getName.returns('Bob');

            protobufVisitor.visitField(mockField, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  string Bob = 0;']);
        });

        it('should return an object representing a Proto3 field coming from a Concerto Double', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.isPrimitive.returns(true);
            mockField.getType.returns('Double');
            mockField.getName.returns('Bob');

            protobufVisitor.visitField(mockField, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  double Bob = 0;']);
        });

        it('should return an object representing a Proto3 field coming from a Concerto Integer', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.isPrimitive.returns(true);
            mockField.getType.returns('Integer');
            mockField.getName.returns('Bob');

            protobufVisitor.visitField(mockField, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  sint64 Bob = 0;']);
        });

        it('should return an object representing a Proto3 field coming from a Concerto Long', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.isPrimitive.returns(true);
            mockField.getType.returns('Long');
            mockField.getName.returns('Bob');

            protobufVisitor.visitField(mockField, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  sint64 Bob = 0;']);
        });

        it('should return an object representing a Proto3 field coming from a Concerto DateTime', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.isPrimitive.returns(true);
            mockField.getType.returns('DateTime');
            mockField.getName.returns('Bob');

            protobufVisitor.visitField(mockField, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  google.protobuf.Timestamp Bob = 0;']);
        });

        it('should return an object representing a Proto3 field coming from a Concerto Boolean', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.isPrimitive.returns(true);
            mockField.getType.returns('Boolean');
            mockField.getName.returns('Bob');

            protobufVisitor.visitField(mockField, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  bool Bob = 0;']);
        });

        it('should return an object representing a Proto3 field that is an array', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.isPrimitive.returns(true);
            mockField.getType.returns('String');
            mockField.getName.returns('Bob');
            mockField.isArray.returns(true);

            protobufVisitor.visitField(mockField, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  repeated string Bob = 0;']);
        });

        it('should return an object representing a Proto3 field that is a map <String, String>', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            sandbox.restore();

            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const getType               = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockField             = sinon.createStubInstance(Field);
            const findStub              = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            mockField.getModelFile.returns({ getType: getType });
            getType.returns(mockMapDeclaration);
            findStub.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('String');
            mockField.getName.returns('map1');
            mockMapDeclaration.getName.returns('map1');
            mockMapDeclaration.getModelFile.returns({
                getType: type => ({
                    isScalarDeclaration: () => type === 'SSN',
                    getType: () => 'String'
                })
            });
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            protobufVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  map<string, string> map1 = 0;']);

            sandbox.restore();
        });

        it('should return an object representing a Proto3 field that is a map <String, DateTime>', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const getType               = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockField             = sinon.createStubInstance(Field);
            const findStub              = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            mockField.getModelFile.returns({ getType: getType });
            getType.returns(mockMapDeclaration);
            findStub.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('DateTime');
            mockField.getName.returns('map1');
            mockMapDeclaration.getName.returns('map1');
            mockMapDeclaration.getModelFile.returns({
                getType: type => ({
                    isScalarDeclaration: () => type === 'SSN',
                    getType: () => 'String'
                })
            });
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            protobufVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  map<string, google.protobuf.Timestamp> map1 = 0;']);

            sandbox.restore();
        });

        it('should return an object representing a Proto3 field that is a map <String, SSN>', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const getType               = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockField             = sinon.createStubInstance(Field);
            const findStub              = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            mockField.getModelFile.returns({ getType: getType });
            getType.returns(mockMapDeclaration);
            findStub.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('SSN');
            mockField.getName.returns('map1');
            mockMapDeclaration.getName.returns('map1');
            mockMapDeclaration.getModelFile.returns({
                getType: type => ({
                    isScalarDeclaration: () => type === 'SSN',
                    getType: () => 'String'
                })
            });
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            protobufVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  map<string, string> map1 = 0;']);

            sandbox.restore();
        });

        it('should return an object representing a Proto3 field that is a map <String, Concept>', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const getType               = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockField             = sinon.createStubInstance(Field);
            const findStub              = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            mockField.getModelFile.returns({ getType: getType });
            getType.returns(mockMapDeclaration);
            findStub.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('Concept');
            mockField.getName.returns('map1');
            mockMapDeclaration.getName.returns('map1');
            mockMapDeclaration.getModelFile.returns({
                getType: type => ({
                    isScalarDeclaration: () => type === 'SSN',
                    getType: () => 'String'
                })
            });
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            protobufVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  map<string, Concept> map1 = 0;']);

            sandbox.restore();
        });

        it('should return an object representing a Proto3 field that is a map <SSN, String>', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const getType               = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockField             = sinon.createStubInstance(Field);
            const findStub              = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            mockField.getModelFile.returns({ getType: getType });
            getType.returns(mockMapDeclaration);
            findStub.returns(mockMapDeclaration);
            getKeyType.returns('SSN');
            getValueType.returns('String');
            mockField.getName.returns('map1');
            mockMapDeclaration.getName.returns('map1');
            mockMapDeclaration.getModelFile.returns({
                getType: type => ({
                    isScalarDeclaration: () => type === 'SSN',
                    getType: () => 'String'
                })
            });
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            protobufVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  map<string, string> map1 = 0;']);

            sandbox.restore();
        });

        it('should return an object representing a Proto3 field that is a map <SSN, Employee>', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            sandbox.restore();

            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const getType               = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockField             = sinon.createStubInstance(Field);
            const findStub              = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();


            mockField.getModelFile.returns({ getType: getType });
            getType.returns(mockMapDeclaration);
            findStub.returns(mockMapDeclaration);
            getKeyType.returns('SSN');
            getValueType.returns('Employee');
            mockField.getName.returns('map1');
            mockMapDeclaration.getName.returns('map1');
            mockMapDeclaration.getModelFile.returns({
                getType: type => ({
                    isScalarDeclaration: () => type === 'SSN',
                    getType: () => 'String'
                })
            });
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            protobufVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  map<string, Employee> map1 = 0;']);

            sandbox.restore();
        });

        it('should return an object representing a Proto3 field that is a map <String, Double>', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            sandbox.restore();

            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const getType               = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockField             = sinon.createStubInstance(Field);
            const findStub              = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            mockField.getModelFile.returns({ getType: getType });
            getType.returns(mockMapDeclaration);
            findStub.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('Double');
            mockField.getName.returns('map1');
            mockMapDeclaration.getName.returns('map1');
            mockMapDeclaration.getModelFile.returns({
                getType: type => ({
                    isScalarDeclaration: () => type === 'SSN',
                    getType: () => 'String'
                })
            });
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            protobufVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  map<string, double> map1 = 0;']);
        });

        it('should return an object representing a Proto3 field that is a map <String, Integer>', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            sandbox.restore();

            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const getType               = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockField             = sinon.createStubInstance(Field);
            const findStub              = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            mockField.getModelFile.returns({ getType: getType });
            getType.returns(mockMapDeclaration);
            findStub.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('Integer');
            mockField.getName.returns('map1');
            mockMapDeclaration.getName.returns('map1');
            mockMapDeclaration.getModelFile.returns({
                getType: type => ({
                    isScalarDeclaration: () => type === 'SSN',
                    getType: () => 'String'
                })
            });
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            protobufVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  map<string, sint64> map1 = 0;']);
        });

        it('should return an object representing a Proto3 field that is a map <String, Long>', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            sandbox.restore();

            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const getType               = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockField             = sinon.createStubInstance(Field);
            const findStub              = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            mockField.getModelFile.returns({ getType: getType });
            getType.returns(mockMapDeclaration);
            findStub.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('Long');
            mockField.getName.returns('map1');
            mockMapDeclaration.getName.returns('map1');
            mockMapDeclaration.getModelFile.returns({
                getType: type => ({
                    isScalarDeclaration: () => type === 'SSN',
                    getType: () => 'String'
                })
            });
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            protobufVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.callCount.should.deep.equal(1);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '  map<string, sint64> map1 = 0;']);
        });
    });

    describe('visit CTO file', () => {
        it('should process an APAP protocol CTO file', async () => {
            sandbox.restore();
            const modelManager = await ModelLoader.loadModelManager(
                [path.resolve(__dirname, './data/apapProtocol.cto')]
            );
            const writer = new InMemoryWriter();

            modelManager.accept(
                new ProtobufVisitor(), {
                    fileWriter: writer
                }
            );

            const expectedMetamodelProtobuf = fs.readFileSync(
                path.resolve(
                    __dirname,
                    './data/concerto.metamodel.v0_4_0-expected.proto'
                ),
                'utf8'
            );
            const expectedCommonmarkProtobuf = fs.readFileSync(
                path.resolve(
                    __dirname,
                    './data/org.accordproject.commonmark.v0_5_0-expected.proto'
                ),
                'utf8'
            );
            const expectedApapPartyProtobuf = fs.readFileSync(
                path.resolve(
                    __dirname,
                    './data/org.accordproject.party.v0_2_0-expected.proto'
                ),
                'utf8'
            );
            const expectedApapProtocolProtobuf = fs.readFileSync(
                path.resolve(
                    __dirname,
                    './data/org.accordproject.protocol.v1_0_0-expected.proto'
                ),
                'utf8'
            );

            assert.equal(
                writer.data.get('concerto.metamodel.v0_4_0.proto'),
                expectedMetamodelProtobuf.replace(/\r\n/g, '\n')
            );

            assert.equal(
                writer.data.get('org.accordproject.commonmark.v0_5_0.proto'),
                expectedCommonmarkProtobuf.replace(/\r\n/g, '\n')
            );

            assert.equal(
                writer.data.get('org.accordproject.party.v0_2_0.proto'),
                expectedApapPartyProtobuf.replace(/\r\n/g, '\n')
            );

            assert.equal(
                writer.data.get('org.accordproject.protocol.v1_0_0.proto'),
                expectedApapProtocolProtobuf.replace(/\r\n/g, '\n')
            );
        });
    });
});
