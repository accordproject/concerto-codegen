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

const XmlSchemaVisitor = require('../../../../lib/codegen/fromcto/xmlschema/xmlschemavisitor.js');

const ClassDeclaration = require('@accordproject/concerto-core').ClassDeclaration;
const EnumDeclaration = require('@accordproject/concerto-core').EnumDeclaration;
const MapDeclaration = require('@accordproject/concerto-core').MapDeclaration;
const EnumValueDeclaration = require('@accordproject/concerto-core').EnumValueDeclaration;
const Field = require('@accordproject/concerto-core').Field;
const ModelFile = require('@accordproject/concerto-core').ModelFile;
const ModelManager = require('@accordproject/concerto-core').ModelManager;
const RelationshipDeclaration = require('@accordproject/concerto-core').RelationshipDeclaration;
const ScalarDeclaration = require('@accordproject/concerto-core').ScalarDeclaration;
const FileWriter = require('@accordproject/concerto-util').FileWriter;
const InMemoryWriter = require('@accordproject/concerto-util').InMemoryWriter;
const ModelUtil = require('@accordproject/concerto-core').ModelUtil;
let sandbox = sinon.createSandbox();

describe('XmlSchemaVisitor', function () {
    let xmlSchemaVisitor;
    let mockFileWriter;
    beforeEach(() => {
        xmlSchemaVisitor = new XmlSchemaVisitor();
        mockFileWriter = sinon.createStubInstance(FileWriter);
    });

    describe('visit', () => {
        let param;
        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };
        });

        it('should return visitEnumDeclaration for a EnumDeclaration', () => {
            let thing = sinon.createStubInstance(EnumDeclaration);
            thing.isEnum.returns(true);
            let mockSpecialVisit = sinon.stub(xmlSchemaVisitor, 'visitEnumDeclaration');
            mockSpecialVisit.returns('Duck');

            xmlSchemaVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitClassDeclaration for a ClassDeclaration', () => {
            let thing = sinon.createStubInstance(ClassDeclaration);
            thing.isClassDeclaration.returns(true);
            let mockSpecialVisit = sinon.stub(xmlSchemaVisitor, 'visitClassDeclaration');
            mockSpecialVisit.returns('Duck');

            xmlSchemaVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitField for a Field', () => {
            let thing = sinon.createStubInstance(Field);
            thing.isField.returns(true);
            let mockSpecialVisit = sinon.stub(xmlSchemaVisitor, 'visitField');
            mockSpecialVisit.returns('Duck');

            xmlSchemaVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitField for a scalar Field with the optional modifier of the property', () => {
            let scalarField = sinon.createStubInstance(Field);
            let thing = sinon.createStubInstance(Field);
            thing.isTypeScalar.returns(true);
            thing.isOptional.returns(true);
            thing.getScalarField.returns(scalarField);
            let mockSpecialVisit = sinon.stub(xmlSchemaVisitor, 'visitField');
            mockSpecialVisit.returns('Duck');

            xmlSchemaVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(scalarField, param, true).should.be.ok;
        });

        it('should return visitRelationship for a RelationshipDeclaration', () => {
            let thing = sinon.createStubInstance(RelationshipDeclaration);
            thing.isRelationship.returns(true);
            let mockSpecialVisit = sinon.stub(xmlSchemaVisitor, 'visitRelationship');
            mockSpecialVisit.returns('Duck');

            xmlSchemaVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitEnumValueDeclaration for a EnumValueDeclaration', () => {
            let thing = sinon.createStubInstance(EnumValueDeclaration);
            thing.isEnumValue.returns(true);
            let mockSpecialVisit = sinon.stub(xmlSchemaVisitor, 'visitEnumValueDeclaration');
            mockSpecialVisit.returns('Duck');

            xmlSchemaVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should throw an error when an unrecognised type is supplied', () => {
            let thing = 'Something of unrecognised type';

            (() => {
                xmlSchemaVisitor.visit(thing, param);
            }).should.throw('Unrecognised "Something of unrecognised type"');
        });
    });

    describe('visitModelManager', () => {
        it('should visit each of the model files in a ModelManager', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockModelManager = sinon.createStubInstance(ModelManager);
            mockModelManager.isModelManager.returns(true);

            mockModelManager.accept = function(visitor, parameters) {
                return visitor.visit(this, parameters);
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getNamespace.returns('org.imported');
            mockModelManager.getType.returns(mockClassDeclaration);

            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.isModelFile.returns(true);
            mockModelFile.getImports.returns([]);
            mockModelFile.getModelManager.returns(mockModelManager);

            mockModelFile.accept = function(visitor, parameters) {
                return visitor.visit(this, parameters);
            };
            mockModelFile.getNamespace.returns('org.hyperledger.composer.system');
            mockModelFile.getAllDeclarations.returns([mockClassDeclaration]);
            mockModelFile.getImports.returns(['org.imported.ImportedType']);
            mockModelManager.getModelFiles.returns([mockModelFile]);

            xmlSchemaVisitor.visit(mockModelManager, param);

            param.fileWriter.openFile.withArgs('org.hyperledger.composer.system.xsd').calledOnce.should.be.ok;
            param.fileWriter.writeLine.callCount.should.deep.equal(6);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<?xml version="1.0"?>']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '<xs:schema xmlns:org.hyperledger.composer.system="org.hyperledger.composer.system" targetNamespace="org.hyperledger.composer.system" elementFormDefault="qualified" xmlns:xs="http://www.w3.org/2001/XMLSchema" ']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'xmlns:org.imported="org.imported"']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([0, '>']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, '<xs:import namespace="org.imported" schemaLocation="org.imported.xsd"/>']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '</xs:schema>']);

            param.fileWriter.closeFile.calledOnce.should.be.ok;
        });
    });

    describe('visitModelFile', () => {
        it('should handle system namespace', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockModelManager = sinon.createStubInstance(ModelManager);
            mockModelManager.isModelManager.returns(true);

            mockModelManager.accept = function(visitor, parameters) {
                return visitor.visit(this, parameters);
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getNamespace.returns('org.imported');
            mockModelManager.getType.returns(mockClassDeclaration);

            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.getImports.returns([]);
            mockModelFile.isModelFile.returns(true);
            mockModelFile.getModelManager.returns(mockModelManager);

            mockModelFile.accept = function(visitor, parameters) {
                return visitor.visit(this, parameters);
            };
            mockModelFile.getNamespace.returns('org.hyperledger.composer.system');
            mockModelFile.getAllDeclarations.returns([mockClassDeclaration]);
            mockModelFile.getImports.returns(['org.imported.ImportedType']);

            mockModelManager.getModelFiles.returns([mockModelFile]);

            xmlSchemaVisitor.visitModelManager(mockModelManager, param);

            param.fileWriter.openFile.withArgs('org.hyperledger.composer.system.xsd').calledOnce.should.be.ok;
            param.fileWriter.writeLine.callCount.should.deep.equal(6);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<?xml version="1.0"?>']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '<xs:schema xmlns:org.hyperledger.composer.system="org.hyperledger.composer.system" targetNamespace="org.hyperledger.composer.system" elementFormDefault="qualified" xmlns:xs="http://www.w3.org/2001/XMLSchema" ']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'xmlns:org.imported="org.imported"']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([0, '>']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, '<xs:import namespace="org.imported" schemaLocation="org.imported.xsd"/>']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '</xs:schema>']);

            param.fileWriter.closeFile.calledOnce.should.be.ok;
        });

        it('should not import the same namespace more than once', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockModelManager = sinon.createStubInstance(ModelManager);
            mockModelManager.isModelManager.returns(true);

            mockModelManager.accept = function(visitor, parameters) {
                return visitor.visit(this, parameters);
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getNamespace.returns('org.imported');
            mockClassDeclaration.getName.returns('ImportedType');
            mockModelManager.getType.withArgs('org.imported.ImportedType').returns(mockClassDeclaration);

            let mockClassDeclaration2 = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration2.isClassDeclaration.returns(true);
            mockClassDeclaration2.getNamespace.returns('org.imported');
            mockClassDeclaration.getName.returns('AnotherImportedType');
            mockModelManager.getType.withArgs('org.imported.AnotherImportedType').returns(mockClassDeclaration2);

            let mockClassDeclaration3 = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration3.isClassDeclaration.returns(true);
            mockClassDeclaration3.getNamespace.returns('org.different');
            mockClassDeclaration3.getName.returns('Type');
            mockModelManager.getType.withArgs('org.different.Type').returns(mockClassDeclaration3);

            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.isModelFile.returns(true);
            mockModelFile.getModelManager.returns(mockModelManager);

            mockModelFile.getImports.returns(['org.imported.ImportedType','org.imported.AnotherImportedType', 'org.different.Type']);

            mockModelFile.accept = function(visitor, parameters) {
                return visitor.visit(this, parameters);
            };
            mockModelFile.getNamespace.returns('org.foo');
            mockModelFile.getAllDeclarations.returns([mockClassDeclaration]);
            mockModelManager.getModelFiles.returns([mockModelFile]);

            xmlSchemaVisitor.visitModelManager(mockModelManager, param);

            param.fileWriter.openFile.withArgs('org.foo.xsd').calledOnce.should.be.ok;
            param.fileWriter.writeLine.callCount.should.deep.equal(8);
            let index=0;
            param.fileWriter.writeLine.getCall(index++).args.should.deep.equal([0, '<?xml version="1.0"?>']);
            param.fileWriter.writeLine.getCall(index++).args.should.deep.equal([0, '<xs:schema xmlns:org.foo="org.foo" targetNamespace="org.foo" elementFormDefault="qualified" xmlns:xs="http://www.w3.org/2001/XMLSchema" ']);
            param.fileWriter.writeLine.getCall(index++).args.should.deep.equal([0, 'xmlns:org.imported="org.imported"']);
            param.fileWriter.writeLine.getCall(index++).args.should.deep.equal([0, 'xmlns:org.different="org.different"']);
            param.fileWriter.writeLine.getCall(index++).args.should.deep.equal([0, '>']);
            param.fileWriter.writeLine.getCall(index++).args.should.deep.equal([0, '<xs:import namespace="org.imported" schemaLocation="org.imported.xsd"/>']);
            param.fileWriter.writeLine.getCall(index++).args.should.deep.equal([0, '<xs:import namespace="org.different" schemaLocation="org.different.xsd"/>']);
            param.fileWriter.writeLine.getCall(index++).args.should.deep.equal([0, '</xs:schema>']);

            param.fileWriter.closeFile.calledOnce.should.be.ok;
        });
    });

    describe('visitEnumDeclaration', () => {
        it('should write the class declaration for an enum', () => {
            let acceptSpy = sinon.spy();

            let param = {
                fileWriter: mockFileWriter
            };

            let mockEnumDeclaration = sinon.createStubInstance(EnumDeclaration);
            mockEnumDeclaration.isEnum.returns(true);
            mockEnumDeclaration.getName.returns('Person');
            mockEnumDeclaration.getNamespace.returns('org.acme');
            mockEnumDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            let mockModelManager = sinon.createStubInstance(ModelManager);
            mockModelManager.isModelManager.returns(true);
            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.isModelFile.returns(true);
            mockModelFile.getModelManager.returns(mockModelManager);
            mockEnumDeclaration.getModelFile.returns(mockModelFile);

            xmlSchemaVisitor.visitEnumDeclaration(mockEnumDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(5);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<xs:simpleType name="Person">']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, '<xs:restriction base="xs:string">']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([1, '</xs:restriction>']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([0, '</xs:simpleType>']);

            acceptSpy.withArgs(xmlSchemaVisitor, param).calledTwice.should.be.ok;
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
            mockClassDeclaration.getNamespace.returns('org.acme');
            mockClassDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            xmlSchemaVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(5);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<xs:complexType name="Person">']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([0, '</xs:complexType>']);

            acceptSpy.withArgs(xmlSchemaVisitor, param).calledTwice.should.be.ok;
        });

        it('should write the class declaration for a class with a super type', () => {
            let acceptSpy = sinon.spy();

            let param = {
                fileWriter: mockFileWriter
            };

            let mockSuperType = sinon.createStubInstance(ClassDeclaration);
            mockSuperType.isClassDeclaration.returns(true);
            mockSuperType.getNamespace.returns('org.acme');
            mockSuperType.getName.returns('Human');
            let mockModelManager = sinon.createStubInstance(ModelManager);
            mockModelManager.isModelManager.returns(true);
            mockModelManager.getType.returns(mockSuperType);
            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.isModelFile.returns(true);
            mockModelFile.getModelManager.returns(mockModelManager);

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getModelFile.returns(mockModelFile);
            mockClassDeclaration.getName.returns('Person');
            mockClassDeclaration.getNamespace.returns('org.acme');
            mockClassDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);
            mockClassDeclaration.getSuperType.returns('org.acme.Human');

            xmlSchemaVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(9);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<xs:complexType name="Person">']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, '<xs:complexContent>']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([1, '<xs:extension base="org.acme:Human">']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([1, '</xs:extension>']);
            param.fileWriter.writeLine.getCall(6).args.should.deep.equal([1, '</xs:complexContent>']);
            param.fileWriter.writeLine.getCall(7).args.should.deep.equal([0, '</xs:complexType>']);

            acceptSpy.withArgs(xmlSchemaVisitor, param).calledTwice.should.be.ok;
        });
    });


    describe('visitMapDeclaration', () => {

        before(() => {
            sandbox.stub(ModelUtil, 'parseNamespace').callsFake(() => {
                return {name:'org.acme'};
            });
        });

        after(() => {
            sandbox.restore();
        });

        it('should write the map declaration for a map <String, String>', () => {

            let param = {
                fileWriter: mockFileWriter
            };

            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const findStub              = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            findStub.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('String');
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            xmlSchemaVisitor.visitMapDeclaration(mockMapDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(12);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<xs:complexType name="Map1">']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([2, '<xs:element name="entry" type="org.acme:Map1EntryType" minOccurs="0" maxOccurs="unbounded"/>']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, '</xs:complexType>']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '<xs:element name="Map1" type="org.acme:Map1"/>']);

            param.fileWriter.writeLine.getCall(6).args.should.deep.equal([0, '<xs:complexType name="Map1EntryType">']);
            param.fileWriter.writeLine.getCall(7).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(8).args.should.deep.equal([2, '<xs:element name="key" type="xs:string"/>']);
            param.fileWriter.writeLine.getCall(9).args.should.deep.equal([2, '<xs:element name="value" type="xs:string"/>']);
            param.fileWriter.writeLine.getCall(10).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(11).args.should.deep.equal([0, '</xs:complexType>']);
        });


        it('should write the map declaration for a map <String, SSN>', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockDeclaration       = sinon.createStubInstance(ScalarDeclaration);
            const isScalarDeclaration   = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();
            const getType               = sinon.stub();
            const getScalarType         = sinon.stub();

            mockMapDeclaration.getModelFile.returns({ getType: getType});
            getType.returns(mockDeclaration);
            mockDeclaration.isClassDeclaration.returns(false);
            mockDeclaration.isScalarDeclaration.returns(true);
            mockDeclaration.getType.returns('String');
            getKeyType.returns('String');
            getValueType.returns('SSN');
            getScalarType.returns('String');
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });
            isScalarDeclaration.returns(true);

            xmlSchemaVisitor.visitMapDeclaration(mockMapDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(12);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<xs:complexType name="Map1">']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([2, '<xs:element name="entry" type="org.acme:Map1EntryType" minOccurs="0" maxOccurs="unbounded"/>']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, '</xs:complexType>']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '<xs:element name="Map1" type="org.acme:Map1"/>']);

            param.fileWriter.writeLine.getCall(6).args.should.deep.equal([0, '<xs:complexType name="Map1EntryType">']);
            param.fileWriter.writeLine.getCall(7).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(8).args.should.deep.equal([2, '<xs:element name="key" type="xs:string"/>']);
            param.fileWriter.writeLine.getCall(9).args.should.deep.equal([2, '<xs:element name="value" type="xs:string"/>']);
            param.fileWriter.writeLine.getCall(10).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(11).args.should.deep.equal([0, '</xs:complexType>']);
        });

        it('should write the map declaration for a map <String, Person>', () => {

            let param = {
                fileWriter: mockFileWriter
            };

            sandbox.stub(ModelUtil, 'getNamespace').callsFake(() => {
                return {name:'org.acme'};
            });

            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockDeclaration       = sinon.createStubInstance(ClassDeclaration);
            const mockModelFile         = sinon.createStubInstance(ModelFile);
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            mockMapDeclaration.getModelFile.returns(mockModelFile);
            mockModelFile.getNamespace.returns('org.acme');
            mockModelFile.getType.returns(mockDeclaration);
            mockDeclaration.isClassDeclaration.returns(true);
            mockDeclaration.getType.returns('Person');
            mockMapDeclaration.isClassDeclaration.returns(true);
            getKeyType.returns('String');
            getValueType.returns('Person');
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            xmlSchemaVisitor.visitMapDeclaration(mockMapDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(12);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<xs:complexType name="Map1">']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([2, '<xs:element name="entry" type="org.acme:Map1EntryType" minOccurs="0" maxOccurs="unbounded"/>']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, '</xs:complexType>']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '<xs:element name="Map1" type="org.acme:Map1"/>']);
        });

        it('should write the map declaration for a map <String, Long>', () => {

            let param = {
                fileWriter: mockFileWriter
            };

            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);

            getKeyType.returns('String');
            getValueType.returns('Long');
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            xmlSchemaVisitor.visitMapDeclaration(mockMapDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(12);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<xs:complexType name="Map1">']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([2, '<xs:element name="entry" type="org.acme:Map1EntryType" minOccurs="0" maxOccurs="unbounded"/>']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, '</xs:complexType>']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '<xs:element name="Map1" type="org.acme:Map1"/>']);

            param.fileWriter.writeLine.getCall(6).args.should.deep.equal([0, '<xs:complexType name="Map1EntryType">']);
            param.fileWriter.writeLine.getCall(7).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(8).args.should.deep.equal([2, '<xs:element name="key" type="xs:string"/>']);
            param.fileWriter.writeLine.getCall(9).args.should.deep.equal([2, '<xs:element name="value" type="xs:long"/>']);
            param.fileWriter.writeLine.getCall(10).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(11).args.should.deep.equal([0, '</xs:complexType>']);
        });

        it('should write the map declaration for a map <String, Double>', () => {

            let param = {
                fileWriter: mockFileWriter
            };

            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);

            getKeyType.returns('String');
            getValueType.returns('Double');
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            xmlSchemaVisitor.visitMapDeclaration(mockMapDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(12);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<xs:complexType name="Map1">']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([2, '<xs:element name="entry" type="org.acme:Map1EntryType" minOccurs="0" maxOccurs="unbounded"/>']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, '</xs:complexType>']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '<xs:element name="Map1" type="org.acme:Map1"/>']);

            param.fileWriter.writeLine.getCall(6).args.should.deep.equal([0, '<xs:complexType name="Map1EntryType">']);
            param.fileWriter.writeLine.getCall(7).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(8).args.should.deep.equal([2, '<xs:element name="key" type="xs:string"/>']);
            param.fileWriter.writeLine.getCall(9).args.should.deep.equal([2, '<xs:element name="value" type="xs:double"/>']);
            param.fileWriter.writeLine.getCall(10).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(11).args.should.deep.equal([0, '</xs:complexType>']);
        });

        it('should write the map declaration for a map <String, Integer>', () => {

            let param = {
                fileWriter: mockFileWriter
            };

            const isClassDeclaration    = sinon.stub();
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);

            getKeyType.returns('String');
            getValueType.returns('Integer');
            isClassDeclaration.returns(true);
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            xmlSchemaVisitor.visitMapDeclaration(mockMapDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(12);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<xs:complexType name="Map1">']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([2, '<xs:element name="entry" type="org.acme:Map1EntryType" minOccurs="0" maxOccurs="unbounded"/>']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, '</xs:complexType>']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '<xs:element name="Map1" type="org.acme:Map1"/>']);

            param.fileWriter.writeLine.getCall(6).args.should.deep.equal([0, '<xs:complexType name="Map1EntryType">']);
            param.fileWriter.writeLine.getCall(7).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(8).args.should.deep.equal([2, '<xs:element name="key" type="xs:string"/>']);
            param.fileWriter.writeLine.getCall(9).args.should.deep.equal([2, '<xs:element name="value" type="xs:integer"/>']);
            param.fileWriter.writeLine.getCall(10).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(11).args.should.deep.equal([0, '</xs:complexType>']);
        });

        it('should write the map declaration for a map <String, Concept>', () => {

            let param = {
                fileWriter: mockFileWriter
            };
            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const mockDeclaration       = sinon.createStubInstance(ClassDeclaration);
            const mockModelFile         = sinon.createStubInstance(ModelFile);
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            sandbox.restore();

            mockMapDeclaration.getNamespace.returns('org.acme@1.0.0');
            mockMapDeclaration.getModelFile.returns(mockModelFile);
            mockModelFile.getNamespace.returns('org.acme');
            mockModelFile.getType.returns(mockDeclaration);
            mockDeclaration.isClassDeclaration.returns(true);
            mockDeclaration.getType.returns('Concept');
            mockDeclaration.getFullyQualifiedName.returns('concerto@1.0.0.Concept');
            mockMapDeclaration.isClassDeclaration.returns(true);
            getKeyType.returns('String');
            getValueType.returns('Concept');
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            xmlSchemaVisitor.visitMapDeclaration(mockMapDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(12);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '<xs:complexType name="Map1">']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([2, '<xs:element name="entry" type="org.acme:Map1EntryType" minOccurs="0" maxOccurs="unbounded"/>']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, '</xs:complexType>']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '<xs:element name="Map1" type="org.acme:Map1"/>']);

            param.fileWriter.writeLine.getCall(6).args.should.deep.equal([0, '<xs:complexType name="Map1EntryType">']);
            param.fileWriter.writeLine.getCall(7).args.should.deep.equal([1, '<xs:sequence>']);
            param.fileWriter.writeLine.getCall(8).args.should.deep.equal([2, '<xs:element name="key" type="xs:string"/>']);
            param.fileWriter.writeLine.getCall(9).args.should.deep.equal([2, '<xs:element name="value" type="concerto:Concept"/>']);
            param.fileWriter.writeLine.getCall(10).args.should.deep.equal([1, '</xs:sequence>']);
            param.fileWriter.writeLine.getCall(11).args.should.deep.equal([0, '</xs:complexType>']);

        });


    });

    describe('visitField', () => {
        it('should write a line for a String field', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('String');
            mockField.getName.returns('Bob');

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string"/>').calledOnce.should.be.ok;
        });

        it('should write a line for a Long field', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('Long');
            mockField.getName.returns('Bob');

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:long"/>').calledOnce.should.be.ok;
        });

        it('should write a line for a Double field', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('Double');
            mockField.getName.returns('Bob');

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:double"/>').calledOnce.should.be.ok;
        });

        it('should write a line for a DateTime field', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('DateTime');
            mockField.getName.returns('Bob');

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:dateTime"/>').calledOnce.should.be.ok;
        });

        it('should write a line for a Boolean field', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('Boolean');
            mockField.getName.returns('Bob');

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:boolean"/>').calledOnce.should.be.ok;
        });

        it('should write a line for a Integer field', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('Integer');
            mockField.getName.returns('Bob');

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:integer"/>').calledOnce.should.be.ok;
        });

        it('should write a line for an object field', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('org.acme.Foo');
            mockField.getName.returns('Bob');

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="org.acme:Foo"/>').calledOnce.should.be.ok;
        });

        it('should write a line for an optional field', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('String');
            mockField.getName.returns('Bob');
            mockField.isOptional.returns(true);

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string" minOccurs="0"/>').calledOnce.should.be.ok;
        });

        it('should write a line for a field that is optional because of its property', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('String');
            mockField.getName.returns('Bob');
            mockField.isOptional.returns(false);

            xmlSchemaVisitor.visitField(mockField, param, true);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string" minOccurs="0"/>').calledOnce.should.be.ok;
        });

        it('should write a line for a field thats an array', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('String');
            mockField.getName.returns('Bob');
            mockField.isArray.returns(true);

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string" minOccurs="0" maxOccurs="unbounded"/>').calledOnce.should.be.ok;
        });

        it('should write a line for an array field with both size constraints', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('String');
            mockField.getName.returns('Bob');
            mockField.isArray.returns(true);
            mockField.getSizeValidator.returns({
                getMinSize: () => 1,
                getMaxSize: () => 10
            });

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string" minOccurs="1" maxOccurs="10"/>').calledOnce.should.be.ok;
        });

        it('should write a line for an array field with only min size constraint', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('String');
            mockField.getName.returns('Bob');
            mockField.isArray.returns(true);
            mockField.getSizeValidator.returns({
                getMinSize: () => 2,
                getMaxSize: () => null
            });

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string" minOccurs="2" maxOccurs="unbounded"/>').calledOnce.should.be.ok;
        });

        it('should write a line for an array field with only max size constraint', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('String');
            mockField.getName.returns('Bob');
            mockField.isArray.returns(true);
            mockField.getSizeValidator.returns({
                getMinSize: () => null,
                getMaxSize: () => 5
            });

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string" minOccurs="0" maxOccurs="5"/>').calledOnce.should.be.ok;
        });

        it('should write a line for an optional array field with size constraints', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('String');
            mockField.getName.returns('Bob');
            mockField.isArray.returns(true);
            mockField.isOptional.returns(true);
            mockField.getSizeValidator.returns({
                getMinSize: () => 1,
                getMaxSize: () => 10
            });

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string" minOccurs="0" maxOccurs="10"/>').calledOnce.should.be.ok;
        });

        it('should write an inline complexType for a map field with both size constraints', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockMapDecl = sinon.createStubInstance(MapDeclaration);
            mockMapDecl.isMapDeclaration.returns(true);

            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.getType.returns(mockMapDecl);
            let mockParent = sinon.createStubInstance(ClassDeclaration);
            mockParent.getModelFile.returns(mockModelFile);

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('org.acme.Labels');
            mockField.getName.returns('metadata');
            mockField.getType.returns('Labels');
            mockField.isArray.returns(false);
            mockField.isPrimitive.returns(false);
            mockField.getParent.returns(mockParent);
            mockField.getSizeValidator.returns({
                getMinSize: () => 1,
                getMaxSize: () => 20
            });

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="metadata">').calledOnce.should.be.ok;
            param.fileWriter.writeLine.withArgs(5, '<xs:element name="entry" type="org.acme:LabelsEntryType" minOccurs="1" maxOccurs="20"/>').calledOnce.should.be.ok;
            param.fileWriter.writeLine.withArgs(2, '</xs:element>').calledOnce.should.be.ok;
        });

        it('should write an inline complexType for a map field with only min size', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockMapDecl = sinon.createStubInstance(MapDeclaration);
            mockMapDecl.isMapDeclaration.returns(true);

            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.getType.returns(mockMapDecl);
            let mockParent = sinon.createStubInstance(ClassDeclaration);
            mockParent.getModelFile.returns(mockModelFile);

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('org.acme.Labels');
            mockField.getName.returns('metadata');
            mockField.getType.returns('Labels');
            mockField.isArray.returns(false);
            mockField.isPrimitive.returns(false);
            mockField.getParent.returns(mockParent);
            mockField.getSizeValidator.returns({
                getMinSize: () => 3,
                getMaxSize: () => null
            });

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(5, '<xs:element name="entry" type="org.acme:LabelsEntryType" minOccurs="3" maxOccurs="unbounded"/>').calledOnce.should.be.ok;
        });

        it('should write an inline complexType for a map field with only max size', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockMapDecl = sinon.createStubInstance(MapDeclaration);
            mockMapDecl.isMapDeclaration.returns(true);

            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.getType.returns(mockMapDecl);
            let mockParent = sinon.createStubInstance(ClassDeclaration);
            mockParent.getModelFile.returns(mockModelFile);

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('org.acme.Labels');
            mockField.getName.returns('metadata');
            mockField.getType.returns('Labels');
            mockField.isArray.returns(false);
            mockField.isPrimitive.returns(false);
            mockField.getParent.returns(mockParent);
            mockField.getSizeValidator.returns({
                getMinSize: () => null,
                getMaxSize: () => 10
            });

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(5, '<xs:element name="entry" type="org.acme:LabelsEntryType" minOccurs="0" maxOccurs="10"/>').calledOnce.should.be.ok;
        });

        it('should write an inline complexType for an optional map field with size constraints', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockMapDecl = sinon.createStubInstance(MapDeclaration);
            mockMapDecl.isMapDeclaration.returns(true);

            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.getType.returns(mockMapDecl);
            let mockParent = sinon.createStubInstance(ClassDeclaration);
            mockParent.getModelFile.returns(mockModelFile);

            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('org.acme.Labels');
            mockField.getName.returns('metadata');
            mockField.getType.returns('Labels');
            mockField.isArray.returns(false);
            mockField.isOptional.returns(true);
            mockField.isPrimitive.returns(false);
            mockField.getParent.returns(mockParent);
            mockField.getSizeValidator.returns({
                getMinSize: () => 1,
                getMaxSize: () => 20
            });

            xmlSchemaVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="metadata" minOccurs="0">').calledOnce.should.be.ok;
            param.fileWriter.writeLine.withArgs(5, '<xs:element name="entry" type="org.acme:LabelsEntryType" minOccurs="1" maxOccurs="20"/>').calledOnce.should.be.ok;
        });

        /**
         * Returns a stub of a String field with a string validator.
         * @param {Object} validator - the results of the validator methods
         * @returns {Field} the stub
         */
        function mockStringField(validator) {
            const mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns('String');
            mockField.getName.returns('Bob');
            mockField.getValidator.returns({
                getMinLength: () => validator.minLength,
                getMaxLength: () => validator.maxLength,
                getRegex: () => validator.regex ?? null,
            });
            return mockField;
        }

        /**
         * Returns the facets that a stub file writer was given for a field.
         * @param {FileWriter} fileWriter - the stub file writer
         * @returns {string[]} the lines written at the indentation of facets
         */
        function facetLines(fileWriter) {
            return fileWriter.writeLine.args.filter(([indent]) => indent === 5).map(([, line]) => line);
        }

        /**
         * Returns a stub of a number field with a number validator.
         * @param {string} type - the Concerto type of the field
         * @param {number|null} lowerBound - the lower bound of the validator
         * @param {number|null} upperBound - the upper bound of the validator
         * @returns {Field} the stub
         */
        function mockNumberField(type, lowerBound, upperBound) {
            const mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getFullyQualifiedTypeName.returns(type);
            mockField.getName.returns('Bob');
            mockField.getValidator.returns({
                getLowerBound: () => lowerBound,
                getUpperBound: () => upperBound,
            });
            return mockField;
        }

        it('should write length facets for a String field with a length validator', () => {
            xmlSchemaVisitor.visitField(mockStringField({ minLength: 1, maxLength: 10 }), { fileWriter: mockFileWriter });

            mockFileWriter.writeLine.args.should.deep.equal([
                [2, '<xs:element name="Bob">'],
                [3, '<xs:simpleType>'],
                [4, '<xs:restriction base="xs:string">'],
                [5, '<xs:minLength value="1"/>'],
                [5, '<xs:maxLength value="10"/>'],
                [4, '</xs:restriction>'],
                [3, '</xs:simpleType>'],
                [2, '</xs:element>'],
            ]);
        });

        it('should write a minLength facet of 0 and leave out a missing maxLength', () => {
            xmlSchemaVisitor.visitField(mockStringField({ minLength: 0, maxLength: null }), { fileWriter: mockFileWriter });

            facetLines(mockFileWriter).should.deep.equal(['<xs:minLength value="0"/>']);
        });

        it('should write a pattern facet for a String field with a regex validator', () => {
            xmlSchemaVisitor.visitField(mockStringField({ regex: /^[A-Z]{3}$/ }), { fileWriter: mockFileWriter });

            mockFileWriter.writeLine.args.should.deep.equal([
                [2, '<xs:element name="Bob">'],
                [3, '<xs:simpleType>'],
                [4, '<xs:restriction base="xs:string">'],
                [5, '<xs:pattern value="[A-Z]{3}"/>'],
                [4, '</xs:restriction>'],
                [3, '</xs:simpleType>'],
                [2, '</xs:element>'],
            ]);
        });

        it('should escape a pattern for an XML attribute', () => {
            xmlSchemaVisitor.visitField(mockStringField({ regex: /^[^<&>"]*$/ }), { fileWriter: mockFileWriter });

            facetLines(mockFileWriter).should.deep.equal(['<xs:pattern value="[^&lt;&amp;&gt;&quot;]*"/>']);
        });

        it('should write the length facets but no pattern for a regex that a pattern cannot express', () => {
            xmlSchemaVisitor.visitField(mockStringField({ maxLength: 5, regex: /^(?!admin)/ }), { fileWriter: mockFileWriter });

            facetLines(mockFileWriter).should.deep.equal(['<xs:maxLength value="5"/>']);
        });

        it('should write a plain element when a validator has no facets', () => {
            xmlSchemaVisitor.visitField(mockStringField({ regex: /^(?!admin)/ }), { fileWriter: mockFileWriter });

            mockFileWriter.writeLine.args.should.deep.equal([
                [2, '<xs:element name="Bob" type="xs:string"/>'],
            ]);
        });

        it('should write range facets for Integer, Long and Double fields', () => {
            [['Integer', 'xs:integer', 0, 10], ['Long', 'xs:long', -5, 5], ['Double', 'xs:double', 0, 2.5]].forEach(([type, xsType, lower, upper]) => {
                const fileWriter = sinon.createStubInstance(FileWriter);
                xmlSchemaVisitor.visitField(mockNumberField(type, lower, upper), { fileWriter });

                fileWriter.writeLine.args.should.deep.equal([
                    [2, '<xs:element name="Bob">'],
                    [3, '<xs:simpleType>'],
                    [4, `<xs:restriction base="${xsType}">`],
                    [5, `<xs:minInclusive value="${lower}"/>`],
                    [5, `<xs:maxInclusive value="${upper}"/>`],
                    [4, '</xs:restriction>'],
                    [3, '</xs:simpleType>'],
                    [2, '</xs:element>'],
                ]);
            });
        });

        it('should write only the bounds that a range validator has', () => {
            xmlSchemaVisitor.visitField(mockNumberField('Long', null, -1), { fileWriter: mockFileWriter });
            facetLines(mockFileWriter).should.deep.equal(['<xs:maxInclusive value="-1"/>']);

            const fileWriter = sinon.createStubInstance(FileWriter);
            xmlSchemaVisitor.visitField(mockNumberField('Integer', 5, null), { fileWriter });
            facetLines(fileWriter).should.deep.equal(['<xs:minInclusive value="5"/>']);
        });

        it('should leave out the bounds that cannot be written as values of the type', () => {
            [
                // JavaScript reads -9223372036854775808 and 9223372036854775807 as -(2^63) and 2^63
                ['Long', 'xs:long', -(2 ** 63), 2 ** 63],
                // and writes integers from 1e21 with an exponent
                ['Integer', 'xs:integer', -1e21, 1e21],
                ['Double', 'xs:double', -Infinity, Infinity],
            ].forEach(([type, xsType, lower, upper]) => {
                const fileWriter = sinon.createStubInstance(FileWriter);
                xmlSchemaVisitor.visitField(mockNumberField(type, lower, upper), { fileWriter });

                fileWriter.writeLine.args.should.deep.equal([
                    [2, `<xs:element name="Bob" type="${xsType}"/>`],
                ]);
            });

            xmlSchemaVisitor.visitField(mockNumberField('Long', 0, 2 ** 63), { fileWriter: mockFileWriter });
            facetLines(mockFileWriter).should.deep.equal(['<xs:minInclusive value="0"/>']);
        });

        it('should write the bounds that are inside the limits of the type', () => {
            [
                ['Long', 1024 - 2 ** 63, 2 ** 63 - 1024, '-9223372036854775000', '9223372036854775000'],
                ['Integer', -1e20, 1e20, '-100000000000000000000', '100000000000000000000'],
                ['Double', -1e21, 1e21, '-1e+21', '1e+21'],
            ].forEach(([type, lower, upper, lowerValue, upperValue]) => {
                const fileWriter = sinon.createStubInstance(FileWriter);
                xmlSchemaVisitor.visitField(mockNumberField(type, lower, upper), { fileWriter });

                facetLines(fileWriter).should.deep.equal([
                    `<xs:minInclusive value="${lowerValue}"/>`,
                    `<xs:maxInclusive value="${upperValue}"/>`,
                ]);
            });
        });

        it('should write facets for an optional array field with a validator', () => {
            const mockField = mockStringField({ regex: /^[a-z]+$/ });
            mockField.isArray.returns(true);
            mockField.isOptional.returns(true);

            xmlSchemaVisitor.visitField(mockField, { fileWriter: mockFileWriter });

            mockFileWriter.writeLine.withArgs(2, '<xs:element name="Bob" minOccurs="0" maxOccurs="unbounded">').calledOnce.should.be.ok;
            facetLines(mockFileWriter).should.deep.equal(['<xs:pattern value="[a-z]+"/>']);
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

            xmlSchemaVisitor.visitEnumValueDeclaration(mockEnumValueDecl, param);

            param.fileWriter.writeLine.withArgs(2, '<xs:enumeration value="Bob"/>').calledOnce.should.be.ok;
        });
    });

    describe('visitRelationship', () => {
        it('should write a line for a relationship', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockRelationship = sinon.createStubInstance(RelationshipDeclaration);
            mockRelationship.isRelationship.returns(true);
            mockRelationship.getFullyQualifiedTypeName.returns('String');
            mockRelationship.getName.returns('Bob');

            xmlSchemaVisitor.visitRelationship(mockRelationship, param);

            param.fileWriter.writeLine.withArgs(1, '+ string Bob');
        });

        it('should write a line for an optional relationship', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockRelationship = sinon.createStubInstance(RelationshipDeclaration);
            mockRelationship.isRelationship.returns(true);
            mockRelationship.getFullyQualifiedTypeName.returns('String');
            mockRelationship.getName.returns('Bob');
            mockRelationship.isOptional.returns(true);

            xmlSchemaVisitor.visitRelationship(mockRelationship, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string" minOccurs="0"/>').calledOnce.should.be.ok;
        });

        it('should write a line for a relationship thats an array', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockRelationship = sinon.createStubInstance(RelationshipDeclaration);
            mockRelationship.isRelationship.returns(true);
            mockRelationship.getFullyQualifiedTypeName.returns('String');
            mockRelationship.getName.returns('Bob');
            mockRelationship.isArray.returns(true);

            xmlSchemaVisitor.visitRelationship(mockRelationship, param);

            param.fileWriter.writeLine.withArgs(1, '+ string Bob');
        });

        it('should write a line for a relationship array with size constraints', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockRelationship = sinon.createStubInstance(RelationshipDeclaration);
            mockRelationship.isRelationship.returns(true);
            mockRelationship.getFullyQualifiedTypeName.returns('String');
            mockRelationship.getName.returns('Bob');
            mockRelationship.isArray.returns(true);
            mockRelationship.getSizeValidator.returns({
                getMinSize: () => 1,
                getMaxSize: () => 50
            });

            xmlSchemaVisitor.visitRelationship(mockRelationship, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string" minOccurs="1" maxOccurs="50"/>').calledOnce.should.be.ok;
        });

        it('should write a line for a relationship array with only min size constraint', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockRelationship = sinon.createStubInstance(RelationshipDeclaration);
            mockRelationship.isRelationship.returns(true);
            mockRelationship.getFullyQualifiedTypeName.returns('String');
            mockRelationship.getName.returns('Bob');
            mockRelationship.isArray.returns(true);
            mockRelationship.getSizeValidator.returns({
                getMinSize: () => 2,
                getMaxSize: () => null
            });

            xmlSchemaVisitor.visitRelationship(mockRelationship, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string" minOccurs="2" maxOccurs="unbounded"/>').calledOnce.should.be.ok;
        });

        it('should write a line for a relationship array with only max size constraint', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockRelationship = sinon.createStubInstance(RelationshipDeclaration);
            mockRelationship.isRelationship.returns(true);
            mockRelationship.getFullyQualifiedTypeName.returns('String');
            mockRelationship.getName.returns('Bob');
            mockRelationship.isArray.returns(true);
            mockRelationship.getSizeValidator.returns({
                getMinSize: () => null,
                getMaxSize: () => 10
            });

            xmlSchemaVisitor.visitRelationship(mockRelationship, param);
            param.fileWriter.writeLine.withArgs(2, '<xs:element name="Bob" type="xs:string" minOccurs="0" maxOccurs="10"/>').calledOnce.should.be.ok;
        });
    });

    describe('maps', () => {
        it('should write map types that can be referenced from other namespaces', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`namespace org.base@1.0.0
concept Address {
    o String city
}
enum Color {
    o RED
}
scalar SSN extends String
map Labels {
    o String
    o String
}`);
            modelManager.addCTOModel(`namespace org.acme@1.0.0
import org.base@1.0.0.{Address, Color, SSN, Labels}
map AddressBook {
    o String
    o Address
}
map Colors {
    o SSN
    o Color
}
map Profiles {
    o String
    o Concept
}
concept Person {
    o AddressBook addresses
    o Colors colors size=[1,3]
    o Labels labels
    o Labels tags size=[,5]
}`);
            const fileWriter = new InMemoryWriter();
            modelManager.accept(xmlSchemaVisitor, { fileWriter });
            const file = fileWriter.getFilesInMemory().get('org.acme@1.0.0.xsd');

            file.should.contain('<xs:complexType name="AddressBook">');
            file.should.contain('<xs:element name="entry" type="org.acme:AddressBookEntryType" minOccurs="0" maxOccurs="unbounded"/>');
            file.should.contain('<xs:element name="AddressBook" type="org.acme:AddressBook"/>');
            file.should.contain('<xs:element name="value" type="org.base:Address"/>');
            file.should.contain('<xs:element name="value" type="org.base:Color"/>');
            file.should.contain('<xs:element name="value" type="concerto:Concept"/>');
            file.should.contain('<xs:element name="addresses" type="org.acme:AddressBook"/>');
            file.should.contain('<xs:element name="entry" type="org.acme:ColorsEntryType" minOccurs="1" maxOccurs="3"/>');
            file.should.contain('<xs:element name="labels" type="org.base:Labels"/>');
            file.should.contain('<xs:element name="entry" type="org.base:LabelsEntryType" minOccurs="0" maxOccurs="5"/>');
            file.should.not.contain('<xs:element name="Colors">');
        });
    });

    describe('validators', () => {
        /**
         * Returns the lines of an element with an anonymous simple type, as InMemoryWriter
         * writes them at an indentation of 2.
         * @param {string} start - the start tag of the element
         * @param {string} base - the base type of the restriction
         * @param {string[]} facets - the facet elements
         * @returns {string} the lines of the element
         */
        function restrictedElement(start, base, facets) {
            return [
                `      ${start}`,
                '         <xs:simpleType>',
                `            <xs:restriction base="${base}">`,
                ...facets.map((facet) => `               ${facet}`),
                '            </xs:restriction>',
                '         </xs:simpleType>',
                '      </xs:element>',
            ].join('\n');
        }

        it('should write the validators of fields, scalars and map keys and values as facets', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`namespace org.base@1.0.0
scalar SSN extends String regex=/^\\d{3}-\\d{2}-\\d{4}$/
scalar Percent extends Double range=[0.0,100.0]
scalar Name extends String`);
            modelManager.addCTOModel(`namespace org.acme@1.0.0
import org.base@1.0.0.{SSN, Percent, Name}
map Scores {
    o SSN
    o Percent
}
concept Person {
    o String name length=[1,10] regex=/^[A-Z]/
    o Integer age range=[0,150]
    o SSN ssn optional
    o Percent[] percents
    o Name nickname
    o String[] tags regex=/^[a-z]+$/
    o Scores scores
}`);
            const fileWriter = new InMemoryWriter();
            modelManager.accept(xmlSchemaVisitor, { fileWriter });
            const file = fileWriter.getFilesInMemory().get('org.acme@1.0.0.xsd');

            file.should.contain(restrictedElement('<xs:element name="key">', 'xs:string', [
                '<xs:pattern value="[0-9]{3}-[0-9]{2}-[0-9]{4}"/>',
            ]));
            file.should.contain(restrictedElement('<xs:element name="value">', 'xs:double', [
                '<xs:minInclusive value="0"/>',
                '<xs:maxInclusive value="100"/>',
            ]));
            file.should.contain(restrictedElement('<xs:element name="name">', 'xs:string', [
                '<xs:minLength value="1"/>',
                '<xs:maxLength value="10"/>',
                '<xs:pattern value="[A-Z][\\s\\S]*"/>',
            ]));
            file.should.contain(restrictedElement('<xs:element name="age">', 'xs:integer', [
                '<xs:minInclusive value="0"/>',
                '<xs:maxInclusive value="150"/>',
            ]));
            file.should.contain(restrictedElement('<xs:element name="ssn" minOccurs="0">', 'xs:string', [
                '<xs:pattern value="[0-9]{3}-[0-9]{2}-[0-9]{4}"/>',
            ]));
            file.should.contain(restrictedElement('<xs:element name="percents" minOccurs="0" maxOccurs="unbounded">', 'xs:double', [
                '<xs:minInclusive value="0"/>',
                '<xs:maxInclusive value="100"/>',
            ]));
            file.should.contain('<xs:element name="nickname" type="xs:string"/>');
            file.should.contain(restrictedElement('<xs:element name="tags" minOccurs="0" maxOccurs="unbounded">', 'xs:string', [
                '<xs:pattern value="[a-z]+"/>',
            ]));
            file.should.contain('<xs:element name="scores" type="org.acme:Scores"/>');
        });
    });

    describe('toXsPattern', () => {
        const ANY = '[\\s\\S]*';

        // the regexes use escapes, characters and classes that a model may contain and
        // that the conversion has to handle, even where JavaScript doesn't need them
        /* eslint-disable no-useless-escape, no-control-regex, no-empty-character-class */
        [
            // anchors, and the ends that need padding because a regex can match anywhere
            [/^abc$/, 'abc'],
            [/abc/, `${ANY}abc${ANY}`],
            [/^abc/, `abc${ANY}`],
            [/abc$/, `${ANY}abc`],
            [/^$/, ''],
            [/^a$|b/, `a|${ANY}b${ANY}`],
            [/^(a|b)$/, '(a|b)'],
            // escapes
            [/^\d\w\s$/, '[0-9][a-zA-Z0-9_][\\s\\p{Z}]'],
            [/^\D\W\S$/, '[^0-9][^a-zA-Z0-9_][^\\s\\p{Z}]'],
            [/^\t\n\r$/, '\\t\\n\\r'],
            [/^\/\$\.\-\\$/, '/$\\.-\\\\'],
            [new RegExp('^a\tb$'), 'a\\tb'],
            // literal characters that XML Schema gives a meaning
            [/^\(\)\*\+\?\|\{\}\[\]\^$/, '\\(\\)\\*\\+\\?\\|\\{\\}\\[\\]\\^'],
            [/^a{$/, 'a\\{'],
            [/^a}]$/, 'a\\}\\]'],
            // character classes
            [/^[\w.-]+$/, '[a-zA-Z0-9_.\\-]+'],
            [/^[^\s\d]$/, '[^\\s\\p{Z}0-9]'],
            [/^[\]\[\\^]$/, '[\\]\\[\\\\\\^]'],
            [/^[a-z0-9]$/, '[a-z0-9]'],
            [/^[!--]$/, '[!-\\-]'],
            [/^[ -\]]$/, '[ -\\]]'],
            [/^[$.]$/, '[$.]'],
            [/^[-a-]$/, '[\\-a\\-]'],
            [/^[\d-z]$/, '[0-9\\-z]'],
            [/^[\t\n]$/, '[\\t\\n]'],
            [/^[\s\S]{1,500}$/, '[\\s\\S]{1,500}'],
            [/^[\D\d][\w\W][\S\s]$/, '[\\s\\S][\\s\\S][\\s\\S]'],
            // groups and quantifiers
            [/^(?:ab)+?c{2,3}?d*?e??f{2,}$/, '(ab)+c{2,3}d*e?f{2,}'],
            [new RegExp('^\u{1F600}+$', 'u'), '\u{1F600}+'],
            // flags that don't change which values match
            [/^a$/gu, 'a'],
            [{ source: '^a$' }, 'a'],
        ].forEach(([regex, pattern]) => {
            it(`should convert ${regex} to ${JSON.stringify(pattern)}`, () => {
                xmlSchemaVisitor.toXsPattern(regex).should.equal(pattern);
            });
        });

        [
            /abc/i,
            /^a$/m,
            /^.$/s,
            /abc/y,
            { source: 'abc', flags: 'v' },
            /^(?=a)/,
            /^(?<=a)b/,
            /^(?<name>a)$/,
            /^(a)\1$/,
            /\bword\b/,
            /\Bx/,
            /^\p{L}+$/u,
            /^\x41$/,
            /^\u0041$/,
            /^\cA$/,
            /^\0$/,
            new RegExp('\\a'),
            /(^a)/,
            /(a$)/,
            /^^a/,
            /a$b/,
            /^a$$/,
            /[]/,
            /[^]/,
            /^[\D]$/,
            /^[\W]$/,
            /^[\S]$/,
            /^[\s\D]$/,
            /^[\s\S\n]$/,
            /^[^\s\S]$/,
            /^[\b]$/,
            /^[\--z]$/,
            new RegExp('^\u{1F600}$'),
            new RegExp('\u0001'),
            new RegExp('[\u0001]'),
        ].forEach((regex) => {
            it(`should not convert ${regex.source ?? regex}${regex.flags ?? ''}`, () => {
                (xmlSchemaVisitor.toXsPattern(regex) === null).should.be.true;
            });
        });
        /* eslint-enable no-useless-escape, no-control-regex, no-empty-character-class */
    });

    describe('toXsName and identifier escaping', () => {
        it('should replace all dollar signs in a name with underscores', () => {
            xmlSchemaVisitor.toXsName('$foo').should.equal('_foo');
            xmlSchemaVisitor.toXsName('$$foo').should.equal('__foo');
            xmlSchemaVisitor.toXsName('a$b$c').should.equal('a_b_c');
            xmlSchemaVisitor.toXsName('$a$b$c$').should.equal('_a_b_c_');
            xmlSchemaVisitor.toXsName('cleanName').should.equal('cleanName');
        });

        it('should escape dollar signs in class, field, enum, and relationship names', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`namespace org.test@1.0.0
enum $Color$Type {
    o $RED$
    o GREEN
}
asset $Super$Base identified by id {
    o String id
}
asset $Sub$Class extends $Super$Base {
    o String $prop$one
    o String $$prop$$two
    o $Color$Type color
    --> $Super$Base $rel$target
}`);
            const fileWriter = new InMemoryWriter();
            modelManager.accept(xmlSchemaVisitor, { fileWriter });
            const file = fileWriter.getFilesInMemory().get('org.test@1.0.0.xsd');

            // Enum declaration and element
            file.should.contain('<xs:simpleType name="_Color_Type">');
            file.should.contain('<xs:element name="_Color_Type" type="org.test:_Color_Type"/>');
            file.should.contain('<xs:enumeration value="_RED_"/>');

            // Super class declaration and element
            file.should.contain('<xs:complexType name="_Super_Base">');
            file.should.contain('<xs:element name="_Super_Base" type="org.test:_Super_Base"/>');

            // Sub class declaration, extension base, and element
            file.should.contain('<xs:complexType name="_Sub_Class">');
            file.should.contain('<xs:extension base="org.test:_Super_Base">');
            file.should.contain('<xs:element name="_Sub_Class" type="org.test:_Sub_Class"/>');

            // Fields and relationship
            file.should.contain('<xs:element name="_prop_one" type="xs:string"/>');
            file.should.contain('<xs:element name="__prop__two" type="xs:string"/>');
            file.should.contain('<xs:element name="color" type="org.test:_Color_Type"/>');
            file.should.contain('<xs:element name="_rel_target" type="org.test:_Super_Base"/>');
        });

        it('should escape dollar signs in map declarations and map field types', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`namespace org.test@1.0.0
map $Map$Data {
    o String
    o String
}
concept Container {
    o $Map$Data $meta$data
}`);
            const fileWriter = new InMemoryWriter();
            modelManager.accept(xmlSchemaVisitor, { fileWriter });
            const file = fileWriter.getFilesInMemory().get('org.test@1.0.0.xsd');

            file.should.contain('<xs:complexType name="_Map_Data">');
            file.should.contain('<xs:element name="_Map_Data" type="org.test:_Map_Data"/>');
            file.should.contain('<xs:element name="entry" type="org.test:_Map_DataEntryType" minOccurs="0" maxOccurs="unbounded"/>');
            file.should.contain('<xs:complexType name="_Map_DataEntryType">');
            file.should.contain('<xs:element name="_meta_data" type="org.test:_Map_Data"/>');
        });
    });
});
