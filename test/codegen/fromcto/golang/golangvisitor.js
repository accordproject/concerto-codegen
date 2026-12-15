/* eslint-disable no-unused-vars */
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
// eslint-disable-next-line no-unused-vars
const should = chai.should();
const sinon = require('sinon');

const GoLangVisitor = require('../../../../lib/codegen/fromcto/golang/golangvisitor.js');

const AssetDeclaration = require('@accordproject/concerto-core').AssetDeclaration;
const ClassDeclaration = require('@accordproject/concerto-core').ClassDeclaration;
const EnumDeclaration = require('@accordproject/concerto-core').EnumDeclaration;
const MapDeclaration = require('@accordproject/concerto-core').MapDeclaration;
const ModelUtil = require('@accordproject/concerto-core').ModelUtil;
const EnumValueDeclaration = require('@accordproject/concerto-core').EnumValueDeclaration;
const Field = require('@accordproject/concerto-core').Field;
const ModelFile = require('@accordproject/concerto-core').ModelFile;
const ModelManager = require('@accordproject/concerto-core').ModelManager;
const FileWriter = require('@accordproject/concerto-util').FileWriter;
let sandbox = sinon.createSandbox();

describe('GoLangVisitor', function () {
    let goVisit;
    let mockFileWriter;

    before(function() {
        process.env.ENABLE_MAP_TYPE = 'true'; // TODO Remove on release of MapType
    });

    beforeEach(() => {
        goVisit = new GoLangVisitor();
        mockFileWriter = sinon.createStubInstance(FileWriter);
    });

    afterEach(function() {
        sandbox.restore();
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
            let mockSpecialVisit = sinon.stub(goVisit, 'visitModelManager');
            mockSpecialVisit.returns('Duck');

            goVisit.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should call visitModelFile for a ModelFile', () => {
            let thing = sinon.createStubInstance(ModelFile);
            thing.isModelFile.returns(true);
            let mockSpecialVisit = sinon.stub(goVisit, 'visitModelFile');
            mockSpecialVisit.returns('Duck');

            goVisit.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should call visitClassDeclaration for a AssetDeclaration', () => {
            let thing = sinon.createStubInstance(AssetDeclaration);
            thing.isClassDeclaration.returns(true);
            let mockSpecialVisit = sinon.stub(goVisit, 'visitClassDeclaration');
            mockSpecialVisit.returns('Duck');

            goVisit.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should call visitEnumDeclaration for a EnumDeclaration', () => {
            let thing = sinon.createStubInstance(EnumDeclaration);
            thing.isEnum.returns(true);
            let mockSpecialVisit = sinon.stub(goVisit, 'visitEnumDeclaration');
            mockSpecialVisit.returns('Duck');

            goVisit.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should call visitClassDeclaration for a ClassDeclaration', () => {
            let thing = sinon.createStubInstance(ClassDeclaration);
            thing.isClassDeclaration.returns(true);
            let mockSpecialVisit = sinon.stub(goVisit, 'visitClassDeclaration');
            mockSpecialVisit.returns('Duck');

            goVisit.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should call visitField for a Field', () => {
            let thing = sinon.createStubInstance(Field);
            thing.isField.returns(true);
            let mockSpecialVisit = sinon.stub(goVisit, 'visitField');
            mockSpecialVisit.returns('Duck');

            goVisit.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should call visitEnumValueDeclaration for a EnumValueDeclaration', () => {
            let thing = sinon.createStubInstance(EnumValueDeclaration);
            thing.isEnumValue.returns(true);
            let mockSpecialVisit = sinon.stub(goVisit, 'visitEnumValueDeclaration');
            mockSpecialVisit.returns('Duck');

            goVisit.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should throw an error when an unrecognised type is supplied', () => {
            let thing = 'Something of unrecognised type';

            (() => {
                goVisit.visit(thing, param);
            }).should.throw('Unrecognised type: string, value: \'Something of unrecognised type\'');
        });
    });

    describe('visitModelManager', () => {

        it('should call accept for each model file', () => {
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

            goVisit.visitModelManager(mockModelManagerDefinition, param);
            acceptSpy.withArgs(goVisit, param).calledTwice.should.be.ok;
        });
    });

    describe('visitModelFile', () => {
        let param;

        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };
        });

        it('should open the modelFile\'s namespace\'s .go file and write to it', () => {
            let acceptSpy = sinon.spy();

            let mockContainsDateTimeField = sinon.stub(goVisit, 'containsDateTimeField');
            mockContainsDateTimeField.returns(false);

            let mockModelFileDefinition = sinon.createStubInstance(ModelFile);
            mockModelFileDefinition.isModelFile.returns(true);
            mockModelFileDefinition.getNamespace.returns('org.acme');
            mockModelFileDefinition.getImports.returns([]);
            mockModelFileDefinition.getAllDeclarations.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            goVisit.visitModelFile(mockModelFileDefinition, param);
            param.fileWriter.openFile.withArgs('org.acme.go').calledOnce.should.be.ok;
            param.fileWriter.closeFile.calledOnce.should.be.ok;
            acceptSpy.withArgs(goVisit, param).calledTwice.should.be.ok;
        });

        it('should open the modelFile\'s namespace\'s .go file and write to it importing time when needed', () => {
            let acceptSpy = sinon.spy();

            let mockContainsDateTimeField = sinon.stub(goVisit, 'containsDateTimeField');
            mockContainsDateTimeField.returns(true);

            let mockModelFileDefinition = sinon.createStubInstance(ModelFile);
            mockModelFileDefinition.isModelFile.returns(true);
            mockModelFileDefinition.getNamespace.returns('org.acme');
            mockModelFileDefinition.getImports.returns([]);
            mockModelFileDefinition.getAllDeclarations.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            goVisit.visitModelFile(mockModelFileDefinition, param);
            param.fileWriter.openFile.withArgs('org.acme.go').calledOnce.should.be.ok;
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '// Package org_acme contains domain objects and was generated from Concerto namespace org.acme.']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, 'package org_acme']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'import "time"']);
            param.fileWriter.closeFile.calledOnce.should.be.ok;
            acceptSpy.withArgs(goVisit, param).calledTwice.should.be.ok;
        });
    });

    describe('visitEnumDeclaration', () => {
        let param;

        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };
        });

        it('should write lines defining type and const and call accept for each property', () => {
            let acceptSpy = sinon.spy();
            let mockEnumDeclaration = sinon.createStubInstance(EnumDeclaration);
            mockEnumDeclaration.isEnum.returns(true);
            mockEnumDeclaration.getName.returns('Bob');
            mockEnumDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            goVisit.visitEnumDeclaration(mockEnumDeclaration, param);

            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'type Bob int']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, 'const (']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, ')']);
            acceptSpy.withArgs(goVisit, param).calledTwice.should.be.ok;
        });
    });

    describe('visitClassDeclaration', () => {
        let param;

        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };
        });

        it('should write lines defining type call accept for each property', () => {
            let acceptSpy = sinon.spy();
            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getName.returns('Bob');
            mockClassDeclaration.getFullyQualifiedName.returns('org.acme.Bob');
            mockClassDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            goVisit.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'type Bob struct {']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '}']);

            acceptSpy.withArgs(goVisit, param).calledTwice.should.be.ok;
        });

        it('should write lines defining type and call accept for each property embedding the super type as necessary', () => {
            let acceptSpy = sinon.spy();
            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getName.returns('Bob');
            mockClassDeclaration.getFullyQualifiedName.returns('com.example.Bob');
            mockClassDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);
            mockClassDeclaration.getSuperType.returns('org.acme.Person');

            goVisit.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'type Bob struct {']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([1, 'org_acme.Person']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, '}']);
            acceptSpy.withArgs(goVisit, param).calledTwice.should.be.ok;
        });
    });

    describe('visitField', () => {
        let param;

        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };

            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return false;
            });

        });

        it('should write a line defining a field', () => {
            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.isArray.returns(false);
            mockField.getName.returns('bob');
            let mockGoType = sinon.stub(goVisit, 'toGoType');
            mockGoType.returns('string');

            goVisit.visitField(mockField, param);

            param.fileWriter.writeLine.withArgs(1, 'Bob string `json:"bob"`').calledOnce.should.be.ok;
        });

        it('should write a line defining a field and add [] if an array', () => {
            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.isArray.returns(true);
            mockField.getName.returns('bob');
            let mockGoType = sinon.stub(goVisit, 'toGoType');
            mockGoType.returns('string');

            goVisit.visitField(mockField, param);

            param.fileWriter.writeLine.withArgs(1, 'Bob []string `json:"bob"`').calledOnce.should.be.ok;
        });

        it('should write a line defining a map field ', () => {
            let param = {
                fileWriter: mockFileWriter,
            };

            sandbox.restore();
            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const mockField  = sinon.createStubInstance(Field);
            const getType    = sinon.stub();

            mockField.dummy = 'Dummy Value';
            mockField.getModelFile.returns({ getType: getType });

            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            mockField.getType.returns('Map1');

            getType.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('String');
            mockField.getName.returns('dictionary');
            mockMapDeclaration.getName.returns('dictionary');
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });
            mockMapDeclaration.getModelFile.returns({ getType: getType });

            goVisit.visitField(mockField,param);

            param.fileWriter.writeLine.withArgs(1, 'Dictionary map[string]string `json:"dictionary"`').calledOnce.should.be.ok;
        });

        it('should handle map field when getType returns null for external or primitive types', () => {
            let param = {
                fileWriter: mockFileWriter,
            };

            sandbox.restore();
            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const mockField = sinon.createStubInstance(Field);
            const mockMapDeclaration = sinon.createStubInstance(MapDeclaration);

            mockField.getType.returns('Map1');
            mockField.getName.returns('properties');
            mockField.getModelFile.returns({
                getType: sinon.stub().returns(mockMapDeclaration),
            });

            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.getKey.returns({ getType: () => 'String' });
            mockMapDeclaration.getValue.returns({ getType: () => 'ExternalType' });
            // getType returns null (e.g. cross-namespace or unresolved type)
            mockMapDeclaration.getModelFile.returns({
                getType: sinon.stub().returns(null),
            });

            goVisit.visitField(mockField, param);

            param.fileWriter.writeLine.withArgs(1, 'Properties map[string]ExternalType `json:"properties"`').calledOnce.should.be.ok;
        });

        it('should handle map field with leading $ in field name', () => {
            let param = {
                fileWriter: mockFileWriter,
            };

            sandbox.restore();
            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const mockField = sinon.createStubInstance(Field);
            const getType = sinon.stub();

            mockField.dummy = 'Dummy Value';
            mockField.getModelFile.returns({ getType: getType });

            const mockMapDeclaration = sinon.createStubInstance(MapDeclaration);
            const getKeyType = sinon.stub();
            const getValueType = sinon.stub();

            mockField.getType.returns('Map1');

            getType.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('String');
            mockField.getName.returns('$dictionary');
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });
            mockMapDeclaration.getModelFile.returns({ getType: getType });

            goVisit.visitField(mockField, param);

            param.fileWriter.writeLine.withArgs(1, 'Dictionary map[string]string `json:"$dictionary"`').calledOnce.should.be.ok;
        });

    });

    describe('visitEnumValueDeclaration', () => {
        let param;

        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };
        });

        it('should write a line using the enum value declaration', () => {
            let mockEnumValueDeclaration = sinon.createStubInstance(EnumValueDeclaration);
            mockEnumValueDeclaration.isEnumValue.returns(true);
            mockEnumValueDeclaration.getParent.returns({
                getOwnProperties: () => {
                    return [{
                        getName: () => {
                            return 'Bob';
                        }
                    }];
                },
                getName: () => {
                    return 'Bob';
                }
            });
            mockEnumValueDeclaration.getName.returns('Trevor');

            goVisit.visitEnumValueDeclaration(mockEnumValueDeclaration, param);

            param.fileWriter.writeLine.withArgs(1, 'Trevor').calledOnce.should.be.ok;
        });

        it('should write a line using the enum value decleration adding iota when the first', () => {
            let mockEnumValueDeclaration = sinon.createStubInstance(EnumValueDeclaration);
            mockEnumValueDeclaration.isEnumValue.returns(true);
            mockEnumValueDeclaration.getParent.returns({
                getOwnProperties: () => {
                    return [{
                        getName: () => {
                            return 'Bob';
                        }
                    }];
                },
                getName: () => {
                    return 'Bob';
                }
            });
            mockEnumValueDeclaration.getName.returns('Bob');

            goVisit.visitEnumValueDeclaration(mockEnumValueDeclaration, param);

            param.fileWriter.writeLine.withArgs(1, 'Bob Bob = 1 + iota').calledOnce.should.be.ok;
        });
    });

    describe('containsDateTimeField', () => {
        it('should return true if the model file contains a data and time field', () => {
            let mockModelFileDefinition = sinon.createStubInstance(ModelFile);
            mockModelFileDefinition.isModelFile.returns(true);
            mockModelFileDefinition.getAllDeclarations.returns([
                {
                    getProperties: () => {
                        return [{
                            getType: () => {
                                return 'DateTime';
                            }
                        }];
                    }
                }
            ]);

            goVisit.containsDateTimeField(mockModelFileDefinition).should.deep.equal(true);
        });

        it('should return true if the model file contains a data and time field', () => {
            let mockModelFileDefinition = sinon.createStubInstance(ModelFile);
            mockModelFileDefinition.isModelFile.returns(true);
            mockModelFileDefinition.getAllDeclarations.returns([
                {
                    getProperties: () => {
                        return [{
                            getType: () => {
                                return 'String';
                            }
                        }];
                    }
                }
            ]);

            goVisit.containsDateTimeField(mockModelFileDefinition).should.deep.equal(false);
        });

        it('should return true if the model file contains a map field with DateTime value', () => {
            const mm = new ModelManager();
            const modelFile = mm.addCTOModel(`
                namespace org.acme@1.0.0
                map TimestampMap {
                    o String
                    o DateTime
                }
                concept EventLog {
                    o TimestampMap timestamps
                }
            `);
            goVisit.containsDateTimeField(modelFile).should.be.true;
        });

        it('should return true if the model file contains a map field with a scalar extending DateTime', () => {
            const mm = new ModelManager();
            const modelFile = mm.addCTOModel(`
                namespace org.acme@1.0.0
                scalar EventTime extends DateTime
                map EventMap {
                    o String
                    o EventTime
                }
                concept LogEntry {
                    o EventMap events
                }
            `);
            goVisit.containsDateTimeField(modelFile).should.be.true;
        });

        it('should return false if the model file contains a map field without DateTime', () => {
            const mm = new ModelManager();
            const modelFile = mm.addCTOModel(`
                namespace org.acme@1.0.0
                map StringMap {
                    o String
                    o String
                }
                concept LogEntry {
                    o StringMap items
                }
            `);
            goVisit.containsDateTimeField(modelFile).should.be.false;
        });

        it('should write import "time" when the only DateTime in the model is in a map field', () => {
            const mm = new ModelManager();
            const modelFile = mm.addCTOModel(`
                namespace org.acme@1.0.0
                map TimestampMap {
                    o String
                    o DateTime
                }
                concept EventLog {
                    o TimestampMap timestamps
                }
            `);
            let param = {
                fileWriter: mockFileWriter,
            };
            goVisit.visitModelFile(modelFile, param);
            param.fileWriter.writeLine.withArgs(0, 'import "time"').calledOnce.should.be.ok;
        });

        it('should return false for child class inheriting DateTime map from another namespace', () => {
            const mm = new ModelManager();
            mm.addCTOModel(`
                namespace base@1.0.0
                map TimestampMap {
                    o String
                    o DateTime
                }
                concept Parent {
                    o TimestampMap timestamps
                }
            `);
            const childModelFile = mm.addCTOModel(`
                namespace child@1.0.0
                import base@1.0.0.Parent
                concept Child extends Parent {
                    o String name
                }
            `);
            goVisit.containsDateTimeField(childModelFile).should.be.false;
        });
    });

    describe('toGoType', () => {
        it('should return time.Time for DateTime', () => {
            goVisit.toGoType('DateTime').should.deep.equal('time.Time');
        });

        it('should return bool for Boolean', () => {
            goVisit.toGoType('Boolean').should.deep.equal('bool');
        });

        it('should return string for String', () => {
            goVisit.toGoType('String').should.deep.equal('string');
        });

        it('should return float64 for Double', () => {
            goVisit.toGoType('Double').should.deep.equal('float64');
        });

        it('should return int for Long', () => {
            goVisit.toGoType('Long').should.deep.equal('int64');
        });

        it('should return int32 for Integer', () => {
            goVisit.toGoType('Integer').should.deep.equal('int32');
        });

        it('should return the param as default', () => {
            goVisit.toGoType('Penguin').should.deep.equal('Penguin');
        });
    });

    describe('toGoPackageName', () => {
        it('should replace dots in the passed param with underscore', () => {
            goVisit.toGoPackageName('some.dotted.sequence').should.deep.equal('some_dotted_sequence');
        });
    });

    describe('cross-namespace type qualification', () => {
        it('should qualify cross-namespace fields, array fields, relationships, and maps', () => {
            const mm = new ModelManager();
            mm.addCTOModel(`
                namespace org.acme.base@1.0.0
                enum BaseStatus {
                    o ACTIVE
                }
                concept BaseInfo {
                    o String label
                }
                asset BaseAsset identified by id {
                    o String id
                }
                map BaseStatusMap {
                    o String
                    o BaseStatus
                }
            `, 'base.cto');
            const derivedFile = mm.addCTOModel(`
                namespace org.acme.derived@1.0.0
                import org.acme.base@1.0.0.{BaseStatus, BaseInfo, BaseAsset, BaseStatusMap}
                concept LocalInfo {
                    o String note
                }
                map DerivedInfoMap {
                    o String
                    o BaseInfo
                }
                asset DerivedAsset extends BaseAsset {
                    o BaseInfo info
                    o BaseInfo[] extraInfos
                    o LocalInfo local
                    o BaseStatusMap baseMap
                    o DerivedInfoMap derivedMap
                    --> BaseAsset parentAsset
                    --> BaseAsset[] relatedAssets
                }
            `, 'derived.cto');

            const param = {
                fileWriter: mockFileWriter,
            };

            goVisit.visitModelFile(derivedFile, param);

            mockFileWriter.writeLine.withArgs(1, 'org_acme_base_1_0_0.BaseAsset').calledOnce.should.be.true;
            mockFileWriter.writeLine.withArgs(1, 'Info org_acme_base_1_0_0.BaseInfo `json:"info"`').calledOnce.should.be.true;
            mockFileWriter.writeLine.withArgs(1, 'ExtraInfos []org_acme_base_1_0_0.BaseInfo `json:"extraInfos"`').calledOnce.should.be.true;
            mockFileWriter.writeLine.withArgs(1, 'Local LocalInfo `json:"local"`').calledOnce.should.be.true;
            mockFileWriter.writeLine.withArgs(1, 'BaseMap map[string]org_acme_base_1_0_0.BaseStatus `json:"baseMap"`').calledOnce.should.be.true;
            mockFileWriter.writeLine.withArgs(1, 'DerivedMap map[string]org_acme_base_1_0_0.BaseInfo `json:"derivedMap"`').calledOnce.should.be.true;
            mockFileWriter.writeLine.withArgs(1, 'ParentAsset *org_acme_base_1_0_0.BaseAsset `json:"parentAsset"`').calledOnce.should.be.true;
            mockFileWriter.writeLine.withArgs(1, 'RelatedAssets []*org_acme_base_1_0_0.BaseAsset `json:"relatedAssets"`').calledOnce.should.be.true;
        });

        it('should qualify aliased cross-namespace imports using the target type name', () => {
            const prevImportAliasing = process.env.IMPORT_ALIASING;
            process.env.IMPORT_ALIASING = 'true';
            try {
                const mm = new ModelManager();
                mm.addCTOModel(`
                    namespace org.acme.base@1.0.0
                    concept BaseInfo {
                        o String label
                    }
                `, 'base.cto');
                const derivedFile = mm.addCTOModel(`
                    namespace org.acme.derived@1.0.0
                    import org.acme.base@1.0.0.{BaseInfo as AliasedInfo}
                    concept Wrapper {
                        o AliasedInfo info
                    }
                `, 'derived.cto');

                const param = {
                    fileWriter: mockFileWriter,
                };

                goVisit.visitModelFile(derivedFile, param);

                mockFileWriter.writeLine.withArgs(1, 'Info org_acme_base_1_0_0.BaseInfo `json:"info"`').calledOnce.should.be.true;
            } finally {
                if (prevImportAliasing === undefined) {
                    delete process.env.IMPORT_ALIASING;
                } else {
                    process.env.IMPORT_ALIASING = prevImportAliasing;
                }
            }
        });
    });
});
