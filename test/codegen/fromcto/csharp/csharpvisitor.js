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

const fs = require('fs');
const path = require('path');
const { InMemoryWriter } = require('@accordproject/concerto-util');
const chai = require('chai');
chai.should();
const sinon = require('sinon');

const CSharpVisitor = require('../../../../lib/codegen/fromcto/csharp/csharpvisitor.js');

const ClassDeclaration = require('@accordproject/concerto-core').ClassDeclaration;
const EnumDeclaration = require('@accordproject/concerto-core').EnumDeclaration;
const { ModelUtil, MapDeclaration } = require('@accordproject/concerto-core');
const EnumValueDeclaration = require('@accordproject/concerto-core').EnumValueDeclaration;
const Field = require('@accordproject/concerto-core').Field;
const ModelFile = require('@accordproject/concerto-core').ModelFile;
const ModelManager = require('@accordproject/concerto-core').ModelManager;
const RelationshipDeclaration = require('@accordproject/concerto-core').RelationshipDeclaration;
const FileWriter = require('@accordproject/concerto-util').FileWriter;
const csharpBuiltInTypes = ['bool','byte','char','decimal','double','float','int','long','nint','nuint','sbyte','short',
    'string','uint','ulong','ushort'];
let sandbox = sinon.createSandbox();

describe('CSharpVisitor', function () {
    let csharpVisitor;
    let mockFileWriter;

    beforeEach(() => {
        csharpVisitor = new CSharpVisitor();
        mockFileWriter = sinon.createStubInstance(FileWriter);
        sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
            return false;
        });
    });

    afterEach(() => {
        sandbox.restore();
    });

    describe('visit improved', () => {
        let fileWriter;

        beforeEach(() => {
            fileWriter = new InMemoryWriter();
        });

        it('should default namespaces using just the name portion of the namespace', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept Thing {}
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file = files.get('org.acme@1.2.3.cs');
            file.should.match(/namespace org.acme;/);
        });

        it('should default imported namespaces using just the name portion of the namespace', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme.other@2.3.4

            concept OtherThing {}
            `);
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            import org.acme.other@2.3.4.{ OtherThing }

            concept Thing {
                o OtherThing otherThing
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/namespace org.acme;/);
            file1.should.match(/using org.acme.other;/);
            const file2 = files.get('org.acme.other@2.3.4.cs');
            file2.should.match(/namespace org.acme.other;/);
        });

        csharpBuiltInTypes.forEach(builtInType => {
            it('should use the dotnet built in type '+ builtInType +' if @DotNetType if present', () => {
                const modelManager = new ModelManager({ strict: true });
                modelManager.addCTOModel(`
                namespace org.acme@1.2.3

                concept Thing {
                    @DotNetType("`+ builtInType +`")
                    o String builtInTypeValue
                    @DotNetType("`+ builtInType +`")
                    o String optionalBuiltInTypeValue optional
                }
                `);
                csharpVisitor.visit(modelManager, { fileWriter });
                const files = fileWriter.getFilesInMemory();
                const file = files.get('org.acme@1.2.3.cs');
                let matchText = 'public '+ builtInType + ' builtInTypeValue';
                file.should.match(new RegExp(matchText,'g'));
                matchText = 'public '+ builtInType + '\\? optionalBuiltInTypeValue';
                file.should.match(new RegExp(matchText,'g'));
            });
        });

        it('should throw an error when an non built in @DotNetType is supplied', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept Thing {
                @DotNetType("nonBuiltInType")
                o String builtInTypeValue
            }`);
            (() => {
                csharpVisitor.visit(modelManager, { fileWriter });
            }).should.throw('Malformed @DotNetType decorator');
        });

        it('should use the @DotNetNamespace decorator if present', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            @DotNetNamespace("Org.Acme.Models")
            namespace org.acme@1.2.3

            concept Thing {}
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file = files.get('org.acme@1.2.3.cs');
            file.should.match(/namespace Org.Acme.Models;/);
        });

        it('should throw when @DotNetNamespace has wrong number of arguments', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            @DotNetNamespace("Org.Acme", "Extra")
            namespace org.acme@1.2.3

            concept Thing {}
            `);
            (() => {
                csharpVisitor.visit(modelManager, { fileWriter });
            }).should.throw('Malformed @DotNetNamespace decorator');
        });

        it('should use the imported @DotNetNamespace decorator if present', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            @DotNetNamespace("Org.Acme.OtherModels")
            namespace org.acme.other@2.3.4

            concept OtherThing {}
            `);
            modelManager.addCTOModel(`
            @DotNetNamespace("Org.Acme.Models")
            namespace org.acme@1.2.3

            import org.acme.other@2.3.4.{ OtherThing }

            concept Thing {
                o OtherThing otherThing
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/namespace Org.Acme.Models;/);
            file1.should.match(/using Org.Acme.OtherModels;/);
            const file2 = files.get('org.acme.other@2.3.4.cs');
            file2.should.match(/namespace Org.Acme.OtherModels;/);
        });

        it('should use configured dotnet namespace if model extends from other namespace', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            @DotNetNamespace("Org.Acme.OtherModels")
            namespace org.acme.other@2.3.4

            concept OtherThing {}
            `);
            modelManager.addCTOModel(`
            @DotNetNamespace("Org.Acme.Models")
            namespace org.acme@1.2.3

            import org.acme.other@2.3.4.{ OtherThing }

            concept Thing {
                o OtherThing otherThing
            }

            concept SomeOtherThing extends OtherThing {
                o String someId
            }

            concept SameThing extends Thing {
                o String id
            }

            concept OneMoreThing {
                o String oneMoreThingId
                o Thing thing
            }
            `);
            [
                true, //namespace prefix shouldn't have any effect @DotNetNamespace() is used
                false
            ].forEach((useNamespacePrefix) => {
                let ns = useNamespacePrefix? 'custom.project.ns' : '';
                csharpVisitor.visit(modelManager, { fileWriter, namespacePrefix: ns });
                const files = fileWriter.getFilesInMemory();
                const file1 = files.get('org.acme@1.2.3.cs');
                file1.should.match(/namespace Org.Acme.Models;/);
                file1.should.match(/using Org.Acme.OtherModels;/);
                // should not resolve fqn as parent type belongs to same namespace
                file1.should.match(/class SameThing : Thing/);
                // should not resolve fqn as field type belongs to same namespace
                file1.should.match(/public Thing thing { get; set; }/);
                // should resolve field type with fqn
                file1.should.match(/public Org.Acme.OtherModels.OtherThing otherThing { get; set; }/);
                // should resolve parent type with fqn
                file1.should.match(/class SomeOtherThing : Org.Acme.OtherModels.OtherThing/);
            });
        });

        it('should use fully qualified dotnet namespace if model extends from other namespace', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme.other@2.3.4

            concept OtherThing {}
            `);
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            import org.acme.other@2.3.4.{ OtherThing }

            concept Thing {
                o OtherThing otherThing
            }

            concept SomeOtherThing extends OtherThing {
                o String someId
            }

            concept SameThing extends Thing {
                o String id
            }

            concept OneMoreThing {
                o String oneMoreThingId
                o Thing thing
            }
            `);
            [
                [true, false],
                [false, false],
                [true, true],
                [false, true],
            ].forEach(([useNamespacePrefix, pascalCase]) => {
                let ns = '';
                if (useNamespacePrefix) {
                    ns = pascalCase? 'Custom.Project.Ns' : 'custom.project.ns';
                }
                csharpVisitor.visit(modelManager, { fileWriter, namespacePrefix: ns, pascalCase: pascalCase });
                const files = fileWriter.getFilesInMemory();
                const file1 = files.get('org.acme@1.2.3.cs');
                file1.should.match(/class SameThing : Thing/); // should not resolve fqn as parent type belongs to same namespace
                if (useNamespacePrefix) {
                    if (pascalCase) {
                        file1.should.match(/namespace Custom.Project.Ns.Org.Acme;/);
                        file1.should.match(/using Custom.Project.Ns.Org.Acme.Other;/);
                        file1.should.match(/public Thing Thing { get; set; }/); // should not resolve fqn as field type belongs to same namespace
                        file1.should.match(/public Custom.Project.Ns.Org.Acme.Other.OtherThing OtherThing { get; set; }/); // should resolve field type with fqn (including ns prefix)
                        file1.should.match(/class SomeOtherThing : Custom.Project.Ns.Org.Acme.Other.OtherThing/); // should resolve parent type with fqn (including ns prefix)
                    } else {
                        file1.should.match(/namespace custom.project.ns.org.acme;/);
                        file1.should.match(/using custom.project.ns.org.acme.other;/);
                        file1.should.match(/public Thing thing { get; set; }/); // should not resolve fqn as field type belongs to same namespace
                        file1.should.match(/public custom.project.ns.org.acme.other.OtherThing otherThing { get; set; }/); // should resolve field type with fqn (including ns prefix)
                        file1.should.match(/class SomeOtherThing : custom.project.ns.org.acme.other.OtherThing/); // should resolve parent type with fqn (including ns prefix)
                    }
                } else {
                    if (pascalCase) {
                        file1.should.match(/namespace Org.Acme;/);
                        file1.should.match(/using Org.Acme.Other;/);
                        file1.should.match(/public Org.Acme.Other.OtherThing OtherThing { get; set; }/); // should resolve field type with fqn
                        file1.should.match(/public Thing Thing { get; set; }/); // should not resolve fqn as field type belongs to same namespace
                        file1.should.match(/class SomeOtherThing : Org.Acme.Other.OtherThing/); // should resolve parent type with fqn
                    } else {
                        file1.should.match(/namespace org.acme;/);
                        file1.should.match(/using org.acme.other;/);
                        file1.should.match(/public org.acme.other.OtherThing otherThing { get; set; }/); // should resolve field type with fqn
                        file1.should.match(/public Thing thing { get; set; }/); // should not resolve fqn as field type belongs to same namespace
                        file1.should.match(/class SomeOtherThing : org.acme.other.OtherThing/); // should resolve parent type with fqn
                    }
                }
            });
        });

        it('should use pascal case for the namespace if specified', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept Thing {}
            `);
            csharpVisitor.visit(modelManager, { fileWriter, pascalCase: true });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/namespace Org.Acme;/);
        });

        it('should use pascal case for a concept if specified', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept camelCaseThing {}
            `);
            csharpVisitor.visit(modelManager, { fileWriter, pascalCase: true });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/AccordProject.Concerto.Type\(Namespace = "org.acme".*?Name = "camelCaseThing"/);
            file1.should.match(/class CamelCaseThing/);
        });

        it('should use pascal case for an enum if specified', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            enum camelCaseThing {}
            `);
            csharpVisitor.visit(modelManager, { fileWriter, pascalCase: true });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/enum CamelCaseThing/);
        });

        it('should use pascal case for a property name if specified', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept PascalCaseThing {
                o String someProperty
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, pascalCase: true });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/public string SomeProperty/);
        });

        it('should use pascal case for a type reference if specified', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            enum camelCaseThing {}

            concept PascalCaseThing {
                o camelCaseThing someProperty
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, pascalCase: true });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/enum CamelCaseThing/);
            file1.should.match(/public CamelCaseThing SomeProperty/);
        });

        it('should avoid clashes between class name and property name', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept Model {
                o String Model
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/class Model/);
            file1.should.match(/public string _Model/);
        });

        it('should add identifier attributes for concepts with identified', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept Thing identified {
                o String value
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, pascalCase: true });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/class Thing/);
            file1.should.match(/AccordProject.Concerto.Identifier\(\)/);
            file1.should.match(/public string _Identifier/);
        });

        it('should add ?(nullable) expression for optional fields except for string type', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3
            concept Thing identified by thingId {
                o String thingId
                o String value optional
                o Integer nullableIntValue optional
                o Integer nonNullableIntValue
                o Double nullableDoubleValue optional
                o Double nonNullableDoubleValue
                o Boolean nullableBooleanValue optional
                o Boolean nonNullableBooleanValue
                o DateTime nullableDateTimeValue optional
                o DateTime nonNullableDateTimeValue
                o Long nullableLongValue optional
                o Long nonNullableLongValue
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, pascalCase: true });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/public string ThingId/);
            file1.should.match(/public string\? Value/);
            file1.should.match(/public int\? NullableIntValue/);
            file1.should.match(/public int NonNullableIntValue/);
            file1.should.match(/public double\? NullableDoubleValue/);
            file1.should.match(/public double NonNullableDoubleValue/);
            file1.should.match(/public bool\? NullableBooleanValue/);
            file1.should.match(/public bool NonNullableBooleanValue/);
            file1.should.match(/public System.DateTime\? NullableDateTimeValue/);
            file1.should.match(/public System.DateTime NonNullableDateTimeValue/);
            file1.should.match(/public long\? NullableLongValue/);
            file1.should.match(/public long NonNullableLongValue/);
        });

        it('should add identifier attributes for concepts with identified by', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept Thing identified by thingId {
                o String thingId
                o String value
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, pascalCase: true });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/class Thing/);
            file1.should.match(/AccordProject.Concerto.Identifier\(\)/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.Key\]/);
            file1.should.match(/public string ThingId/);
        });

        it('should use Guid if scalar type with name UUID provided with namespace concerto.scalar', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace concerto.scalar@1.0.0

            scalar UUID extends String default="00000000-0000-0000-0000-000000000000" regex=/^[{]?[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}[}]?$/
            `);
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            import concerto.scalar@1.0.0.{ UUID }

            concept Thing {
                o UUID ThingId
                o UUID SomeOtherId optional
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/namespace org.acme;/);
            file1.should.match(/using concerto.scalar;/);
            file1.should.match(/class Thing/);
            file1.should.match(/public UUID ThingId/);
            file1.should.match(/public UUID\? SomeOtherId/);

            const file2 = files.get('concerto.scalar@1.0.0.cs');
            file2.should.match(/public readonly record struct UUID\(System\.Guid Value\)/);
        });

        it('should emit a JsonConverter for a String-backed scalar (SSN round-trip)', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.0.0

            scalar SSN extends String regex=/\\d{3}-\\d{2}-\\d{4}/

            concept Person identified by ssn {
                o SSN ssn
                o String givenName
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const file = fileWriter.getFilesInMemory().get('org.acme@1.0.0.cs');

            // struct has [JsonConverter] attribute pointing to the companion converter
            file.should.match(/\[System\.Text\.Json\.Serialization\.JsonConverter\(typeof\(SSNJsonConverter\)\)\]/);
            file.should.match(/public readonly record struct SSN\(string Value\)/);

            // companion converter reads/writes as bare string
            file.should.match(/public class SSNJsonConverter : System\.Text\.Json\.Serialization\.JsonConverter<SSN>/);
            file.should.match(/r\.GetString\(\)/);
            file.should.match(/w\.WriteStringValue\(v\.Value\)/);

            // field on Person still typed as SSN (not string)
            file.should.match(/public SSN ssn \{ get; set; \}/);
        });

        it('should emit a JsonConverter for a System.Guid-backed scalar (UUID round-trip)', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace concerto.scalar@1.0.0

            scalar UUID extends String default="00000000-0000-0000-0000-000000000000"
            `);
            modelManager.addCTOModel(`
            namespace org.acme@1.0.0

            import concerto.scalar@1.0.0.{ UUID }

            concept Thing {
                o UUID id
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const scalarFile = fileWriter.getFilesInMemory().get('concerto.scalar@1.0.0.cs');

            // struct is Guid-backed
            scalarFile.should.match(/public readonly record struct UUID\(System\.Guid Value\)/);
            // converter attribute
            scalarFile.should.match(/\[System\.Text\.Json\.Serialization\.JsonConverter\(typeof\(UUIDJsonConverter\)\)\]/);
            // converter reads as Guid, writes as string
            scalarFile.should.match(/public class UUIDJsonConverter : System\.Text\.Json\.Serialization\.JsonConverter<UUID>/);
            scalarFile.should.match(/r\.GetGuid\(\)/);
            scalarFile.should.match(/w\.WriteStringValue\(v\.Value\.ToString\(\)\)/);
        });

        it('should emit a JsonConverter for an Integer-backed scalar (numeric round-trip)', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.0.0

            scalar Age extends Integer range=[0,150]

            concept Person {
                o Age age
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const file = fileWriter.getFilesInMemory().get('org.acme@1.0.0.cs');

            file.should.match(/\[System\.Text\.Json\.Serialization\.JsonConverter\(typeof\(AgeJsonConverter\)\)\]/);
            file.should.match(/public readonly record struct Age\(int Value\)/);
            file.should.match(/public class AgeJsonConverter : System\.Text\.Json\.Serialization\.JsonConverter<Age>/);
            file.should.match(/r\.GetInt32\(\)/);
            file.should.match(/w\.WriteNumberValue\(v\.Value\)/);
        });

        it('should emit a JsonConverter for a Double-backed scalar (numeric round-trip)', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.0.0

            scalar Weight extends Double range=[0.0,500.0]

            concept Item {
                o Weight weight
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const file = fileWriter.getFilesInMemory().get('org.acme@1.0.0.cs');

            file.should.match(/\[System\.Text\.Json\.Serialization\.JsonConverter\(typeof\(WeightJsonConverter\)\)\]/);
            file.should.match(/public readonly record struct Weight\(double Value\)/);
            file.should.match(/public class WeightJsonConverter : System\.Text\.Json\.Serialization\.JsonConverter<Weight>/);
            file.should.match(/r\.GetDouble\(\)/);
            file.should.match(/w\.WriteNumberValue\(v\.Value\)/);
        });

        it('should avoid CS0542 name collision when scalar type is named Value', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.0.0

            scalar Value extends Double

            concept Sample {
                o Value amount
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const file = fileWriter.getFilesInMemory().get('org.acme@1.0.0.cs');

            file.should.match(/public readonly record struct Value\(double RawValue\)/);
            file.should.match(/public static implicit operator double\(Value s\) => s\.RawValue;/);
            file.should.match(/public override string ToString\(\) => RawValue\.ToString\(\);/);
            file.should.match(/w\.WriteNumberValue\(v\.RawValue\)/);
            file.should.not.match(/public readonly record struct Value\(double Value\)/);
        });

        it('should emit a JsonConverter for a Boolean-backed scalar (bool round-trip)', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.0.0

            scalar Flag extends Boolean

            concept Config {
                o Flag enabled
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const file = fileWriter.getFilesInMemory().get('org.acme@1.0.0.cs');

            file.should.match(/\[System\.Text\.Json\.Serialization\.JsonConverter\(typeof\(FlagJsonConverter\)\)\]/);
            file.should.match(/public readonly record struct Flag\(bool Value\)/);
            file.should.match(/public class FlagJsonConverter : System\.Text\.Json\.Serialization\.JsonConverter<Flag>/);
            file.should.match(/r\.GetBoolean\(\)/);
            file.should.match(/w\.WriteBooleanValue\(v\.Value\)/);
        });

        it('should emit a Newtonsoft JsonConverter for a String-backed scalar', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.0.0

            scalar SSN extends String

            concept Person {
                o SSN ssn
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, useNewtonsoftJson: true });
            const file = fileWriter.getFilesInMemory().get('org.acme@1.0.0.cs');
            file.should.match(/\[Newtonsoft\.Json\.JsonConverter\(typeof\(SSNJsonConverter\)\)\]/);
            file.should.match(/public readonly record struct SSN\(string Value\)/);
            file.should.match(/public class SSNJsonConverter : Newtonsoft\.Json\.JsonConverter<SSN>/);
            file.should.match(/public override SSN ReadJson/);
            file.should.match(/\(string\)r\.Value!/);
            file.should.match(/w\.WriteValue\(v\.Value\)/);
        });

        it('should use regex annotation when regex pattern provided to a field', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(fs.readFileSync(path.resolve(__dirname, '../data/model/agreement.cto'), 'utf8'), 'agreement.cto');
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.equal(`namespace org.acme;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using AccordProject.Concerto;
[AccordProject.Concerto.Type(Namespace = "org.acme", Version = "1.2.3", Name = "AgreementBase")]
[System.Text.Json.Serialization.JsonConverter(typeof(AccordProject.Concerto.ConcertoConverterFactorySystem))]
public class AgreementBase : Concept {
   [System.Text.Json.Serialization.JsonPropertyName("$class")]
   public override string _class { get; } = "org.acme@1.2.3.AgreementBase";
   [System.ComponentModel.DataAnnotations.RegularExpression(@"^[^?\\/:<>|]*$", ErrorMessage = "Invalid characters")]
   public string name { get; set; }
   [System.ComponentModel.DataAnnotations.RegularExpression(@"^([^?\\/:<>|+=@-][^?\\/:<>|]*)?$", ErrorMessage = "Invalid characters")]
   public string externalSource { get; set; }
   [System.ComponentModel.DataAnnotations.RegularExpression(@"^([^?\\/:<>|+=@-][^?\\/:<>|]*)?$", ErrorMessage = "Invalid characters")]
   public string externalId { get; set; }
   public string agreementType { get; set; }
   public decimal? value { get; set; }
   [System.ComponentModel.DataAnnotations.RegularExpression(@"^[^\\<\\>]*$", ErrorMessage = "Invalid characters")]
   public string requestor { get; set; }
}
`);
        });

        it('should use min max annotation when string length validator provided to a field', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(fs.readFileSync(path.resolve(__dirname, '../data/model/stringlength.cto'), 'utf8'), 'stringlength.cto');
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.equal(`namespace org.acme;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using AccordProject.Concerto;
[AccordProject.Concerto.Type(Namespace = "org.acme", Version = "1.2.3", Name = "SampleModel")]
[System.Text.Json.Serialization.JsonConverter(typeof(AccordProject.Concerto.ConcertoConverterFactorySystem))]
public class SampleModel : Concept {
   [System.Text.Json.Serialization.JsonPropertyName("$class")]
   public override string _class { get; } = "org.acme@1.2.3.SampleModel";
   [System.ComponentModel.DataAnnotations.MinLength(1)]
   [System.ComponentModel.DataAnnotations.MaxLength(10)]
   [System.ComponentModel.DataAnnotations.RegularExpression(@"^[^?\\/:<>|]*$", ErrorMessage = "Invalid characters")]
   public string stringLengthWithRegex { get; set; }
   [System.ComponentModel.DataAnnotations.MinLength(1)]
   public string stringWithMinLength { get; set; }
   [System.ComponentModel.DataAnnotations.MaxLength(10)]
   public string stringWithMaxLength { get; set; }
   [System.ComponentModel.DataAnnotations.MinLength(10)]
   [System.ComponentModel.DataAnnotations.MaxLength(10)]
   public string stringWithSameMinMaxLength { get; set; }
}
`);
        });

        it('should use min max annotation when string length validator provided to a scalar field of type string', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            scalar ScalarStringLengthWithRegex extends String regex=/^[^?/:<>|]*$/ length=[1,10]
            scalar ScalarStringWithMinLength extends String length=[2,]
            scalar ScalarStringWithMaxLength extends String length=[,100]
            scalar ScalarStringWithSameMinMaxLength extends String length=[3,3]

            concept SampleModel {
                o ScalarStringLengthWithRegex scalarStringLengthWithRegex
                o ScalarStringWithMinLength scalarStringWithMinLength
                o ScalarStringWithMaxLength scalarStringWithMaxLength
                o ScalarStringWithSameMinMaxLength scalarStringWithSameMinMaxLength
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/namespace org.acme;/);
            file1.should.match(/class SampleModel/);
            file1.should.match(/[System.ComponentModel.DataAnnotations.MinLength(1)]/);
            file1.should.match(/[System.ComponentModel.DataAnnotations.MaxLength(10)]/);
            file1.should.match(/public ScalarStringLengthWithRegex scalarStringLengthWithRegex/);
            file1.should.match(/[System.ComponentModel.DataAnnotations.MinLength(2)]/);
            file1.should.match(/public ScalarStringWithMinLength scalarStringWithMinLength/);
            file1.should.match(/[System.ComponentModel.DataAnnotations.MinLength(100)]/);
            file1.should.match(/public ScalarStringWithMaxLength scalarStringWithMaxLength/);
            file1.should.match(/[System.ComponentModel.DataAnnotations.MinLength(3)]/);
            file1.should.match(/[System.ComponentModel.DataAnnotations.MaxLength(3)]/);
            file1.should.match(/public ScalarStringWithSameMinMaxLength scalarStringWithSameMinMaxLength/);
        });

        it('should emit [Range] attribute for Integer, Long, and Double fields with range validators', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept RangeModel {
                o Integer intBothBounds range=[1,100]
                o Long longBothBounds range=[0,9999999999]
                o Double doubleBothBounds range=[0.5,99.9]
                o Integer intLowerOnly range=[5,]
                o Double doubleUpperOnly range=[,1.0]
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.Range\(typeof\(int\), "1", "100"\)\]/);
            file1.should.match(/public int intBothBounds \{ get; set; \}/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.Range\(typeof\(long\), "0", "9999999999"\)\]/);
            file1.should.match(/public long longBothBounds \{ get; set; \}/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.Range\(typeof\(double\), "0\.5", "99\.9"\)\]/);
            file1.should.match(/public double doubleBothBounds \{ get; set; \}/);
            // lower-only: upper defaults to type max
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.Range\(typeof\(int\), "5", "2147483647"\)\]/);
            file1.should.match(/public int intLowerOnly \{ get; set; \}/);
            // upper-only: lower defaults to type min
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.Range\(typeof\(double\), "-1\.7976931348623157E\+308", "1"\)\]/);
            file1.should.match(/public double doubleUpperOnly \{ get; set; \}/);
        });

        it('should emit [Range] attribute for scalar fields backed by numeric types with range validators', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            scalar Age extends Integer range=[0,150]
            scalar Salary extends Long range=[1,]
            scalar Ratio extends Double range=[0.0,1.0]

            concept Person {
                o Age age
                o Salary salary
                o Ratio ratio optional
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.Range\(typeof\(int\), "0", "150"\)\]/);
            file1.should.match(/public Age age \{ get; set; \}/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.Range\(typeof\(long\), "1", "9223372036854775807"\)\]/);
            file1.should.match(/public Salary salary \{ get; set; \}/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.Range\(typeof\(double\), "0", "1"\)\]/);
            file1.should.match(/public Ratio\? ratio \{ get; set; \}/);
        });

        it('should use type min when only upper bound is provided in a scalar range validator', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            scalar Score extends Integer range=[,100]

            concept Result {
                o Score score
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const file1 = fileWriter.getFilesInMemory().get('org.acme@1.2.3.cs');
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.Range\(typeof\(int\), "-2147483648", "100"\)\]/);
        });

        it('should emit [MinLength]/[MaxLength] for array fields with size validators', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3
            concept CollectionModel {
                o String[] tagsBoth size=[1,10]
                o String[] tagsMinOnly size=[2,]
                o String[] tagsMaxOnly size=[,5]
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MinLength\(1\)\]/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MaxLength\(10\)\]/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MinLength\(2\)\]/);
            file1.should.not.match(/MaxLength\(2\)/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MaxLength\(5\)\]/);
            file1.should.not.match(/MinLength\(5\)/);
        });

        it('should emit [MinLength]/[MaxLength] for map fields with size validators', () => {
            sandbox.restore();
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3
            map Labels { o String o String }
            concept Config {
                o Labels both size=[1,20]
                o Labels minOnly size=[3,]
                o Labels maxOnly size=[,10]
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MinLength\(1\)\]/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MaxLength\(20\)\]/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MinLength\(3\)\]/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MaxLength\(10\)\]/);
        });

        it('should emit [MinLength]/[MaxLength] for relationship arrays with size validators', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3
            participant Person identified by email { o String email }
            concept Team {
                --> Person[] both size=[1,50]
                --> Person[] minOnly size=[2,]
                --> Person[] maxOnly size=[,10]
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MinLength\(1\)\]/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MaxLength\(50\)\]/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MinLength\(2\)\]/);
            file1.should.match(/\[System\.ComponentModel\.DataAnnotations\.MaxLength\(10\)\]/);
        });

        it('should emit [JsonExtensionData] on root user classes when enableExtensionData is true with System.Text.Json', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3
            concept MyModel {
                o String name
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, enableExtensionData: true });
            const files = fileWriter.getFilesInMemory();
            const userFile = files.get('org.acme@1.2.3.cs');
            userFile.should.match(/\[System\.Text\.Json\.Serialization\.JsonExtensionData\]/);
            userFile.should.match(/public Dictionary<string, object>\? ExtensionData \{ get; set; \}/);
        });

        it('should emit [JsonExtensionData] with Newtonsoft.Json', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3
            concept MyModel {
                o String name
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, enableExtensionData: true, useNewtonsoftJson: true, useSystemTextJson: false });
            const files = fileWriter.getFilesInMemory();
            const userFile = files.get('org.acme@1.2.3.cs');
            userFile.should.match(/\[Newtonsoft\.Json\.JsonExtensionData\]/);
            userFile.should.match(/public Dictionary<string, object>\? ExtensionData \{ get; set; \}/);
            userFile.should.not.match(/System\.Text\.Json\.Serialization\.JsonExtensionData/);
        });

        it('should emit both [JsonExtensionData] attributes when both serializers are enabled', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3
            concept MyModel {
                o String name
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, enableExtensionData: true, useSystemTextJson: true, useNewtonsoftJson: true });
            const files = fileWriter.getFilesInMemory();
            const userFile = files.get('org.acme@1.2.3.cs');
            userFile.should.match(/\[System\.Text\.Json\.Serialization\.JsonExtensionData\]/);
            userFile.should.match(/\[Newtonsoft\.Json\.JsonExtensionData\]/);
            userFile.should.match(/public Dictionary<string, object>\? ExtensionData \{ get; set; \}/);
        });

        it('should NOT emit [JsonExtensionData] on derived user classes (inherited from parent)', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3
            concept Animal { o String species }
            concept Dog extends Animal { o String breed }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, enableExtensionData: true });
            const files = fileWriter.getFilesInMemory();
            const file = files.get('org.acme@1.2.3.cs');
            const classes = file.split(/(?=\[AccordProject\.Concerto\.Type)/);
            const animalClass = classes.find(c => c.includes('Name = "Animal"'));
            const dogClass = classes.find(c => c.includes('Name = "Dog"'));
            animalClass.should.match(/ExtensionData/);
            dogClass.should.not.match(/ExtensionData/);
        });

        it('should emit [JsonExtensionData] with Newtonsoft.Json per-model generation', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept Address {
                o String street
                o String city
            }

            concept Person {
                o String name
                o Address address
            }
            `);
            for (const model of modelManager.getModelFiles().filter(mf => !mf.isSystemModelFile())) {
                model.accept(csharpVisitor, {
                    fileWriter,
                    useNewtonsoftJson: true,
                    enableExtensionData: true
                });
            }
            const files = fileWriter.getFilesInMemory();
            const file = files.get('org.acme@1.2.3.cs');

            const classes = file.split(/(?=\[AccordProject\.Concerto\.Type)/);
            const addressClass = classes.find(c => c.includes('Name = "Address"'));
            const personClass = classes.find(c => c.includes('Name = "Person"'));
            addressClass.should.match(/\[Newtonsoft\.Json\.JsonExtensionData\]/);
            addressClass.should.match(/public Dictionary<string, object>\? ExtensionData \{ get; set; \}/);
            personClass.should.match(/\[Newtonsoft\.Json\.JsonExtensionData\]/);
            personClass.should.match(/public Dictionary<string, object>\? ExtensionData \{ get; set; \}/);
        });

        it('should generate code that round-trips unknown fields and undeclared declarations', function () {
            this.timeout(60000);
            const { execFileSync } = require('child_process');
            const fs = require('fs');
            const path = require('path');
            const { dirSync } = require('tmp-promise');

            try {
                execFileSync('dotnet', ['--version'], { encoding: 'utf-8', stdio: 'pipe' });
            } catch (e) {
                this.skip('dotnet not available');
            }

            const modelManager = new ModelManager();
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept Address {
                o String street
                o String city
            }

            concept Person {
                o String name
                o Address address
            }
            `);

            const { name: outputDir } = dirSync({ unsafeCleanup: true });

            for (const model of modelManager.getModelFiles().filter(mf => !mf.isSystemModelFile())) {
                model.accept(csharpVisitor, {
                    fileWriter: new (require('@accordproject/concerto-util').FileWriter)(outputDir),
                    useNewtonsoftJson: true,
                    enableExtensionData: true
                });
            }

            const conceptStub = [
                'namespace AccordProject.Concerto {',
                '    public abstract class Concept {',
                '        [Newtonsoft.Json.JsonProperty("$class")]',
                '        public virtual string _class { get; }',
                '    }',
                '    public class ConcertoConverterNewtonsoft : Newtonsoft.Json.JsonConverter {',
                '        public override bool CanConvert(System.Type t) => true;',
                '        public override object ReadJson(Newtonsoft.Json.JsonReader r, System.Type t, object v, Newtonsoft.Json.JsonSerializer s) => s.Deserialize(r, t);',
                '        public override void WriteJson(Newtonsoft.Json.JsonWriter w, object v, Newtonsoft.Json.JsonSerializer s) => s.Serialize(w, v);',
                '        public override bool CanRead => false;',
                '        public override bool CanWrite => false;',
                '    }',
                '    [System.AttributeUsage(System.AttributeTargets.Class)]',
                '    public class TypeAttribute : System.Attribute {',
                '        public string Namespace { get; set; }',
                '        public string Version { get; set; }',
                '        public string Name { get; set; }',
                '        public TypeAttribute(string ns = null, string v = null, string n = null) {}',
                '    }',
                '    [System.AttributeUsage(System.AttributeTargets.Property)]',
                '    public class IdentifierAttribute : System.Attribute {}',
                '}',
            ].join('\n');
            fs.writeFileSync(path.join(outputDir, 'Concept.cs'), conceptStub);

            const program = [
                'using System;',
                'using System.Collections.Generic;',
                'using Newtonsoft.Json;',
                'using Newtonsoft.Json.Linq;',
                'using org.acme;',
                '',
                'var json = "{"',
                '    + "\\"$class\\": \\"org.acme@1.2.3.Person\\","',
                '    + "\\"name\\": \\"Alice\\","',
                '    + "\\"age\\": 30,"',
                '    + "\\"address\\": {"',
                '    + "  \\"$class\\": \\"org.acme@1.2.3.Address\\","',
                '    + "  \\"street\\": \\"123 Main St\\","',
                '    + "  \\"city\\": \\"Springfield\\","',
                '    + "  \\"zipCode\\": \\"12345\\""',
                '    + "},"',
                '    + "\\"employer\\": {"',
                '    + "  \\"$class\\": \\"org.acme@2.0.0.Company\\","',
                '    + "  \\"name\\": \\"Acme Corp\\""',
                '    + "}"',
                '    + "}";',
                '',
                'var person = JsonConvert.DeserializeObject<Person>(json);',
                'var output = JsonConvert.SerializeObject(person, Formatting.None);',
                'var doc = JObject.Parse(output);',
                '',
                'if (doc["age"]?.ToObject<int>() != 30) throw new Exception("age lost");',
                'if (doc["employer"]?["$class"]?.ToString() != "org.acme@2.0.0.Company") throw new Exception("employer.$class lost");',
                'if (doc["employer"]?["name"]?.ToString() != "Acme Corp") throw new Exception("employer.name lost");',
                'if (doc["address"]?["zipCode"]?.ToString() != "12345") throw new Exception("address.zipCode lost");',
                '',
                'Console.WriteLine("ROUNDTRIP_OK");',
            ].join('\n');
            fs.writeFileSync(path.join(outputDir, 'Program.cs'), program);

            const csproj = [
                '<Project Sdk="Microsoft.NET.Sdk">',
                '  <PropertyGroup>',
                '    <OutputType>Exe</OutputType>',
                '    <TargetFramework>net10.0</TargetFramework>',
                '  </PropertyGroup>',
                '  <ItemGroup>',
                '    <PackageReference Include="Newtonsoft.Json" Version="13.0.3" />',
                '  </ItemGroup>',
                '</Project>',
            ].join('\n');
            fs.writeFileSync(path.join(outputDir, 'Test.csproj'), csproj);

            try {
                const result = execFileSync('dotnet', ['run', '--project', outputDir], {
                    encoding: 'utf-8',
                    stdio: ['ignore', 'pipe', 'pipe'],
                    timeout: 60000
                });
                result.should.include('ROUNDTRIP_OK');
            } catch (err) {
                const details = [err.stdout, err.stderr].filter(Boolean).join('\n').trim();
                if (details.includes('not found') || details.includes('SDK')) {
                    this.skip('dotnet SDK not properly configured');
                }
                throw new Error(`Round-trip test failed:\n${details}`);
            }
        });

        it('should NOT emit [JsonExtensionData] when enableExtensionData is not set', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3
            concept MyModel {
                o String name
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const userFile = files.get('org.acme@1.2.3.cs');
            userFile.should.not.match(/JsonExtensionData/);
            userFile.should.not.match(/ExtensionData/);
        });

        it('should emit property initializers for default values on primitive fields', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept Defaults {
                o String name default="Alice"
                o Integer count default=0
                o Long big default=9999999999
                o Double rate default=3.14
                o Boolean active default=true
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/public string name \{ get; set; \} = "Alice";/);
            file1.should.match(/public int count \{ get; set; \} = 0;/);
            file1.should.match(/public long big \{ get; set; \} = 9999999999;/);
            file1.should.match(/public double rate \{ get; set; \} = 3\.14;/);
            file1.should.match(/public bool active \{ get; set; \} = true;/);
        });

        it('should emit property initializers for default values on scalar fields', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            scalar SSN extends String default="000-00-0000"
            scalar Score extends Integer default=100

            concept Person {
                o SSN ssn
                o SSN customSsn default="123-45-6789"
                o Score score
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            // uses scalar declaration default
            file1.should.match(/public SSN ssn \{ get; set; \} = new\("000-00-0000"\);/);
            // field-level default overrides scalar declaration default
            file1.should.match(/public SSN customSsn \{ get; set; \} = new\("123-45-6789"\);/);
            file1.should.match(/public Score score \{ get; set; \} = new\(100\);/);
        });

        it('should emit property initializers for default enum values', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            enum Status {
                o ACTIVE
                o INACTIVE
            }

            concept Task {
                o Status status default="ACTIVE"
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            // Enum default values should be emitted as qualified C# enum members
            file1.should.match(/public Status status \{ get; set; \} = Status.Active;/);
        });

        it('should emit required for non-optional reference fields when flag is enabled', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            scalar SSN extends String

            enum Status {
                o ACTIVE
                o INACTIVE
            }

            concept Child {
                o String id
            }

            concept Parent {
                o String name
                o Integer count
                o String nick optional
                o SSN ssn
                o SSN[] ssns
                o Status status default="ACTIVE"
                o Status state
                o Status[] states
                o Child child
                o Child[] children
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, useRequiredForNonOptionalReferenceTypes: true });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/public required string name \{ get; set; \}/);
            file1.should.match(/public int count \{ get; set; \}/);
            file1.should.match(/public string\? nick \{ get; set; \}/);
            file1.should.match(/public SSN ssn \{ get; set; \}/);
            file1.should.match(/public required SSN\[\] ssns \{ get; set; \}/);
            file1.should.match(/public Status status \{ get; set; \} = Status.Active;/);
            file1.should.match(/public Status state \{ get; set; \}/);
            file1.should.match(/public required Status\[\] states \{ get; set; \}/);
            file1.should.match(/public required Child child \{ get; set; \}/);
            file1.should.match(/public required Child\[\] children \{ get; set; \}/);
            file1.should.not.match(/public required SSN ssn \{ get; set; \}/);
            file1.should.not.match(/public required Status state \{ get; set; \}/);
        });

        it('should not emit required when flag is disabled', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            concept Child {
                o String id
            }

            concept Parent {
                o String name
                o Child child
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, useRequiredForNonOptionalReferenceTypes: false });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/public string name \{ get; set; \}/);
            file1.should.match(/public Child child \{ get; set; \}/);
            file1.should.not.match(/public required string name \{ get; set; \}/);
            file1.should.not.match(/public required Child child \{ get; set; \}/);
        });

        it('should use UUID alias for scalar type UUID with different namespace than concerto.scalar', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.specific.scalar@1.0.0

            scalar UUID extends String default="00000000-0000-0000-0000-000000000000" regex=/^[{]?[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}[}]?$/
            `);
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            import org.specific.scalar@1.0.0.{ UUID }

            concept Thing {
                o UUID ThingId
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/namespace org.acme;/);
            file1.should.match(/using org.specific.scalar;/);
            file1.should.match(/class Thing/);
            file1.should.match(/public UUID ThingId/);

            const file2 = files.get('org.specific.scalar@1.0.0.cs');
            file2.should.match(/public readonly record struct UUID\(string Value\)/);
        });

        it('should use scalar alias for non UUID scalar type', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace concerto.scalar@1.0.0

            scalar SSN extends String
            `);
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            import concerto.scalar@1.0.0.{ SSN }

            concept Thing {
                o SSN ThingId
                o SSN SomeOtherId optional
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/namespace org.acme;/);
            file1.should.match(/class Thing/);
            file1.should.match(/public SSN ThingId/);
            file1.should.match(/public SSN\? SomeOtherId/);

            const file2 = files.get('concerto.scalar@1.0.0.cs');
            file2.should.match(/public readonly record struct SSN\(string Value\)/);
        });

        it('should use the @AcceptedValue decorator if present', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            enum SomeEnum {
                @AcceptedValue("Payment terms")
                o PaymentTerms
                @AcceptedValue("Payment Late Fees")
                o PaymentLateFees
                @AcceptedValue("NA")
                o NotApplicable
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/namespace org.acme;/);
            file1.should.match(/enum SomeEnum/);
            file1.should.match(/[System.Runtime.Serialization.EnumMember(Value = "Payment terms")]/);
            file1.should.match(/PaymentTerms/);
            file1.should.match(/[System.Runtime.Serialization.EnumMember(Value = "Payment Late Fees")]/);
            file1.should.match(/PaymentLateFees/);
            file1.should.match(/[System.Runtime.Serialization.EnumMember(Value = "NA")]/);
            file1.should.match(/NotApplicable/);
        });

        it('should escape C# reserved keywords used as enum values', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            enum Status {
                o Active
                o event
                o fixed
                o virtual
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/enum Status/);
            file1.should.match(/Active,/);
            file1.should.match(/\[System\.Runtime\.Serialization\.EnumMember\(Value = "event"\)\]/);
            file1.should.match(/_event,/);
            file1.should.match(/\[System\.Runtime\.Serialization\.EnumMember\(Value = "fixed"\)\]/);
            file1.should.match(/_fixed,/);
            file1.should.match(/\[System\.Runtime\.Serialization\.EnumMember\(Value = "virtual"\)\]/);
            file1.should.match(/_virtual,/);
        });

        it('should throw an error when an invalid @AcceptedValue provided', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            enum SomeEnum {
                @AcceptedValue("Payment terms", 123)
                o PaymentTerms
            }`);
            (() => {
                csharpVisitor.visit(modelManager, { fileWriter });
            }).should.throw('Malformed @AcceptedValue decorator');
        });

        it('should use relationship id if enableReferenceType param is set to true', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme.other@2.3.4

            concept OtherThing identified by someId {
                o String someId
            }

            concept SomeOtherThing identified {
                o Integer intField
            }
            `);
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            import org.acme.other@2.3.4.{ OtherThing }
            import org.acme.other@2.3.4.{ SomeOtherThing }

            concept Thing {
                o Integer someIntField
                --> OtherThing otherThingId
                --> SomeOtherThing someOtherThingId
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, enableReferenceType: true });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/namespace org.acme;/);
            file1.should.match(/public string otherThingId/);
            file1.should.match(/public string someOtherThingId/);
        });

        it('should use relationship type name when enableReferenceType is set but target has no identifier', () => {
            let mockRelationship = sinon.createStubInstance(RelationshipDeclaration);
            mockRelationship.isRelationship.returns(true);
            mockRelationship.getName.returns('thing');
            mockRelationship.getType.returns('PlainThing');
            mockRelationship.getFullyQualifiedTypeName.returns('org.acme@1.2.3.PlainThing');
            mockRelationship.isArray.returns(false);
            mockRelationship.isOptional.returns(false);
            mockRelationship.getParent.returns({ getModelFile: () => null, getName: () => undefined });

            const mockTypeDecl = { getIdentifierFieldName: () => null };
            const mockModelManager = { getType: () => mockTypeDecl };
            const mockModelFile = { getModelManager: () => mockModelManager };
            mockRelationship.getModelFile.returns(mockModelFile);

            const param = { fileWriter: mockFileWriter, enableReferenceType: true };
            csharpVisitor.visitRelationship(mockRelationship, param);
            param.fileWriter.writeLine.withArgs(1, 'public PlainThing thing { get; set; }').calledOnce.should.be.ok;
        });

        it('should not use relationship id if enableReferenceType param is not set', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace org.acme.other@2.3.4

            concept OtherThing identified by someId {
                o String someId
            }

            concept SomeOtherThing identified {
                o Integer intField
            }
            `);
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            import org.acme.other@2.3.4.{ OtherThing }
            import org.acme.other@2.3.4.{ SomeOtherThing }

            concept Thing {
                o Integer someIntField
                --> OtherThing otherThingId
                --> SomeOtherThing someOtherThingId
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/namespace org.acme;/);
            file1.should.match(/public org.acme.other.OtherThing otherThingId/);
            file1.should.match(/public org.acme.other.SomeOtherThing someOtherThingId/);
        });

        it('should use relationship id (System.Guid) if enableReferenceType param is set to true', () => {
            const modelManager = new ModelManager({ strict: true });
            modelManager.addCTOModel(`
            namespace concerto.scalar@1.0.0

            scalar UUID extends String default="00000000-0000-0000-0000-000000000000" regex=/^[{]?[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}[}]?$/
            `);
            modelManager.addCTOModel(`
            namespace org.acme.other@2.3.4

            import concerto.scalar@1.0.0.{ UUID }

            concept OtherThing identified by id {
                o UUID id
                o String someId
            }

            concept SomeOtherThing identified {
                o Integer intField
            }
            `);
            modelManager.addCTOModel(`
            namespace org.acme@1.2.3

            import org.acme.other@2.3.4.{ OtherThing }
            import org.acme.other@2.3.4.{ SomeOtherThing }

            concept Thing {
                o Integer someIntField
                --> OtherThing otherThingId
                --> SomeOtherThing someOtherThingId
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter, enableReferenceType: true });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.acme@1.2.3.cs');
            file1.should.match(/namespace org.acme;/);
            file1.should.match(/public System.Guid otherThingId/);
            file1.should.match(/public string someOtherThingId/);
        });

        it('should handle imported field which is aliased in a concept', () => {
            const modelManager = new ModelManager({ importAliasing: true });
            modelManager.addCTOModel(`
            namespace org.example.basic@1.0.0
            concept file{
                o String name
            }
            `);
            modelManager.addCTOModel(`
            namespace org.example.complex@1.0.0
            import org.example.basic@1.0.0.{file as f}

            concept folder {
                o String name
                o f[] files
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.example.basic@1.0.0.cs');
            file1.should.match(/namespace org.example.basic;/);
            file1.should.match(/class file : Concept/);
            file1.should.match(/public string name { get; set; }/);

            const file2 = files.get('org.example.complex@1.0.0.cs');
            file2.should.match(/namespace org.example.complex;/);
            file2.should.match(/using org.example.basic;/);
            file2.should.match(/class folder : Concept/);
            file2.should.match(/org.example.basic.file\[\] files/);
        });

        it('should handle imported field which extended in concept', () => {
            const modelManager = new ModelManager({ importAliasing: true });
            modelManager.addCTOModel(`
            namespace org.example.basic@1.0.0
            concept file{
                o String name
            }
            `);
            modelManager.addCTOModel(`
            namespace org.example.complex@1.0.0
            import org.example.basic@1.0.0.{file as f}

            concept bigFile extends f{
            }
            `);
            csharpVisitor.visit(modelManager, { fileWriter });
            const files = fileWriter.getFilesInMemory();
            const file1 = files.get('org.example.basic@1.0.0.cs');
            file1.should.match(/namespace org.example.basic;/);
            file1.should.match(/class file : Concept/);
            file1.should.match(/public string name { get; set; }/);

            const file2 = files.get('org.example.complex@1.0.0.cs');
            file2.should.match(/namespace org.example.complex;/);
            file2.should.match(/using org.example.basic;/);
            file2.should.match(/public class bigFile : org.example.basic.file/);
        });
    });

    describe('visit', () => {
        let param;
        beforeEach(() => {
            param = {
                property1: 'value1'
            };
        });

        it('should return visitModelManager for a ModelManager', () => {
            let thing = sinon.createStubInstance(ModelManager);
            thing.isModelManager.returns(true);
            let mockSpecialVisit = sinon.stub(csharpVisitor, 'visitModelManager');
            mockSpecialVisit.returns('Duck');

            csharpVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitModelFile for a ModelFile', () => {
            let thing = sinon.createStubInstance(ModelFile);
            thing.isModelFile.returns(true);
            let mockSpecialVisit = sinon.stub(csharpVisitor, 'visitModelFile');
            mockSpecialVisit.returns('Duck');

            csharpVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitEnumDeclaration for a EnumDeclaration', () => {
            let thing = sinon.createStubInstance(EnumDeclaration);
            thing.isEnum.returns(true);
            let mockSpecialVisit = sinon.stub(csharpVisitor, 'visitEnumDeclaration');
            mockSpecialVisit.returns('Duck');

            csharpVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitClassDeclaration for a ClassDeclaration', () => {
            let thing = sinon.createStubInstance(ClassDeclaration);
            thing.isClassDeclaration.returns(true);
            let mockSpecialVisit = sinon.stub(csharpVisitor, 'visitClassDeclaration');
            mockSpecialVisit.returns('Duck');

            csharpVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitField for a Field', () => {
            let thing = sinon.createStubInstance(Field);
            thing.isField.returns(true);
            let mockSpecialVisit = sinon.stub(csharpVisitor, 'visitField');
            mockSpecialVisit.returns('Duck');

            csharpVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitRelationship for a RelationshipDeclaration', () => {
            let thing = sinon.createStubInstance(RelationshipDeclaration);
            thing.isRelationship.returns(true);
            let mockSpecialVisit = sinon.stub(csharpVisitor, 'visitRelationship');
            mockSpecialVisit.returns('Duck');

            csharpVisitor.visit(thing, param).should.deep.equal('Duck');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should return visitEnumValueDeclaration for a EnumValueDeclaration', () => {
            let thing = sinon.createStubInstance(EnumValueDeclaration);
            thing.isEnumValue.returns(true);
            let mockSpecialVisit = sinon.stub(csharpVisitor, 'visitEnumValueDeclaration');
            mockSpecialVisit.returns('Goose');

            csharpVisitor.visit(thing, param).should.deep.equal('Goose');

            mockSpecialVisit.calledWith(thing, param).should.be.ok;
        });

        it('should throw an error when an unrecognised type is supplied', () => {
            let thing = 'Something of unrecognised type';

            (() => {
                csharpVisitor.visit(thing, param);
            }).should.throw('Unrecognised type: string, value: \'Something of unrecognised type\'');
        });
    });

    describe('visitModelManager', () => {
        it('should call accept for each model file', () => {
            let acceptSpy = sinon.spy();

            let param = {};

            let mockModelManager = sinon.createStubInstance(ModelManager);
            mockModelManager.isModelManager.returns(true);
            mockModelManager.getModelFiles.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }
            ]);

            csharpVisitor.visitModelManager(mockModelManager, param);

            acceptSpy.withArgs(csharpVisitor, param).calledTwice.should.be.ok;
        });
    });

    describe('visitModelFile', () => {
        let param;
        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };
        });
        it('should write lines for the imports that are not in own namespace (including super types) ignoring primitives', () => {
            let acceptSpy = sinon.spy();
            let mockEnum = sinon.createStubInstance(EnumDeclaration);
            mockEnum.isEnum.returns(true);
            mockEnum.accept = acceptSpy;

            let property1 = {
                isPrimitive: () => {
                    return false;
                },
                getFullyQualifiedTypeName: () => {
                    return 'org.org1.Property1';
                }
            };

            let property2 = {
                isPrimitive: () => {
                    return false;
                },
                getFullyQualifiedTypeName: () => {
                    return 'org.acme.Property2';
                }
            };

            let property3 = {
                isPrimitive: () => {
                    return true;
                },
                getFullyQualifiedTypeName: () => {
                    return 'super.Property3';
                }
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isEnum.returns(false);
            mockClassDeclaration.getSuperType.returns('super.Parent');
            mockClassDeclaration.getProperties.returns([property1, property2, property3]);
            mockClassDeclaration.accept = acceptSpy;

            let mockClassDeclaration2 = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isEnum.returns(false);
            mockClassDeclaration2.getSuperType.returns('super.Parent');
            mockClassDeclaration2.getProperties.returns([]);
            mockClassDeclaration2.accept = acceptSpy;

            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.getNamespace.returns('org.acme');
            mockModelFile.getAllDeclarations.returns([
                mockEnum,
                mockClassDeclaration,
                mockClassDeclaration2
            ]);
            mockModelFile.getImports.returns([
                'org.org1.Import1',
                'org.org1.Import2',
                'org.org2.Import1',
                'super.Property3',
                'super.Parent'
            ]);

            const myParams = {
                ...param,
                namespacePrefix: 'Concerto.Models.'
            };
            csharpVisitor.visitModelFile(mockModelFile, myParams);

            param.fileWriter.openFile.withArgs('org.acme.cs').calledOnce.should.be.ok;
            param.fileWriter.writeLine.callCount.should.equal(6);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'namespace Concerto.Models.org.acme;']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, 'using System.Collections.Generic;']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'using System.ComponentModel.DataAnnotations;']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([0, 'using Concerto.Models.org.org1;']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, 'using Concerto.Models.org.org2;']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, 'using Concerto.Models.super;']);
            param.fileWriter.closeFile.calledOnce.should.be.ok;
            acceptSpy.withArgs(csharpVisitor, myParams).calledThrice.should.be.ok;
        });

        it('should write lines for the imports that are not in own namespace (including super types) ignoring primitives using Newtonsoft.Json', () => {
            let acceptSpy = sinon.spy();
            let mockEnum = sinon.createStubInstance(EnumDeclaration);
            mockEnum.isEnum.returns(true);
            mockEnum.accept = acceptSpy;

            let property1 = {
                isPrimitive: () => {
                    return false;
                },
                getFullyQualifiedTypeName: () => {
                    return 'org.org1.Property1';
                }
            };

            let property2 = {
                isPrimitive: () => {
                    return false;
                },
                getFullyQualifiedTypeName: () => {
                    return 'org.acme.Property2';
                }
            };

            let property3 = {
                isPrimitive: () => {
                    return true;
                },
                getFullyQualifiedTypeName: () => {
                    return 'super.Property3';
                }
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isEnum.returns(false);
            mockClassDeclaration.getSuperType.returns('super.Parent');
            mockClassDeclaration.getProperties.returns([property1, property2, property3]);
            mockClassDeclaration.accept = acceptSpy;

            let mockClassDeclaration2 = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isEnum.returns(false);
            mockClassDeclaration2.getSuperType.returns('super.Parent');
            mockClassDeclaration2.getProperties.returns([]);
            mockClassDeclaration2.accept = acceptSpy;

            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.getNamespace.returns('org.acme');
            mockModelFile.getAllDeclarations.returns([
                mockEnum,
                mockClassDeclaration,
                mockClassDeclaration2
            ]);
            mockModelFile.getImports.returns([
                'org.org1.Import1',
                'org.org1.Import2',
                'org.org2.Import1',
                'super.Property3',
                'super.Parent'
            ]);

            const newtonsoftParams = {
                ...param,
                useNewtonsoftJson: true,
                namespacePrefix: 'Concerto.Models'
            };
            csharpVisitor.visitModelFile(mockModelFile, newtonsoftParams);

            param.fileWriter.openFile.withArgs('org.acme.cs').calledOnce.should.be.ok;
            param.fileWriter.writeLine.callCount.should.equal(6);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'namespace Concerto.Models.org.acme;']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, 'using System.Collections.Generic;']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'using System.ComponentModel.DataAnnotations;']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([0, 'using Concerto.Models.org.org1;']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, 'using Concerto.Models.org.org2;']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, 'using Concerto.Models.super;']);
            param.fileWriter.closeFile.calledOnce.should.be.ok;
            acceptSpy.withArgs(csharpVisitor, newtonsoftParams).calledThrice.should.be.ok;
        });


        it('should write lines for the imports that are not in own namespace ignoring primitives and write lines for importing system type', () => {
            let acceptSpy = sinon.spy();
            let mockEnum = sinon.createStubInstance(EnumDeclaration);
            mockEnum.isEnum.returns(true);
            mockEnum.accept = acceptSpy;

            let property1 = {
                isPrimitive: () => {
                    return false;
                },
                getFullyQualifiedTypeName: () => {
                    return 'org.org1.Property1';
                }
            };

            let property2 = {
                isPrimitive: () => {
                    return false;
                },
                getFullyQualifiedTypeName: () => {
                    return 'org.acme.Property2';
                }
            };

            let property3 = {
                isPrimitive: () => {
                    return false;
                },
                getFullyQualifiedTypeName: () => {
                    return 'org.org1.Property3';
                }
            };

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getProperties.returns([property1, property2, property3]);
            mockClassDeclaration.accept = acceptSpy;

            let mockModelManager = sinon.createStubInstance(ModelManager);
            mockModelManager.isModelManager.returns(true);

            let mockModelFile = sinon.createStubInstance(ModelFile);
            mockModelFile.isModelFile.returns(true);
            mockModelFile.getNamespace.returns('org.acme');
            mockModelFile.getAllDeclarations.returns([
                mockEnum,
                mockClassDeclaration
            ]);
            mockModelFile.getImports.returns([
                'org.org1.Import1',
                'org.org1.Import2',
                'org.org2.Import1'
            ]);
            mockModelFile.getModelManager.returns(mockModelManager);

            const myParams = {
                ...param,
                namespacePrefix: 'Concerto.Models.'
            };
            csharpVisitor.visitModelFile(mockModelFile, myParams);

            param.fileWriter.openFile.withArgs('org.acme.cs').calledOnce.should.be.ok;
            param.fileWriter.writeLine.callCount.should.equal(5);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, 'namespace Concerto.Models.org.acme;']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, 'using System.Collections.Generic;']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'using System.ComponentModel.DataAnnotations;']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([0, 'using Concerto.Models.org.org1;']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([0, 'using Concerto.Models.org.org2;']);
            param.fileWriter.closeFile.calledOnce.should.be.ok;
            acceptSpy.withArgs(csharpVisitor, myParams).calledTwice.should.be.ok;
        });
    });

    describe('visitEnumDeclaration', () => {
        it('should write the export enum and call accept on each property', () => {
            let acceptSpy = sinon.spy();

            let param = {
                fileWriter: mockFileWriter
            };

            let mockEnumDeclaration = sinon.createStubInstance(EnumDeclaration);
            mockEnumDeclaration.isEnum.returns(true);
            mockEnumDeclaration.getName.returns('Bob');
            mockEnumDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);

            csharpVisitor.visitEnumDeclaration(mockEnumDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(3);
            param.fileWriter.writeLine.withArgs(0, '[System.Text.Json.Serialization.JsonConverter(typeof(System.Text.Json.Serialization.JsonStringEnumConverter))]').calledOnce.should.be.ok;
            param.fileWriter.writeLine.withArgs(0, 'public enum Bob {').calledOnce.should.be.ok;
            param.fileWriter.writeLine.withArgs(0, '}').calledOnce.should.be.ok;

            acceptSpy.withArgs(csharpVisitor, param).calledTwice.should.be.ok;
        });

        it('should write Newtonsoft JsonConverter for enum when useNewtonsoftJson is set', () => {
            let mockEnumDeclaration = sinon.createStubInstance(EnumDeclaration);
            mockEnumDeclaration.isEnum.returns(true);
            mockEnumDeclaration.getName.returns('Status');
            mockEnumDeclaration.getOwnProperties.returns([]);
            const newtonsoftParam = { fileWriter: mockFileWriter, useNewtonsoftJson: true };
            csharpVisitor.visitEnumDeclaration(mockEnumDeclaration, newtonsoftParam);
            mockFileWriter.writeLine.withArgs(0, '[Newtonsoft.Json.JsonConverter(typeof(Newtonsoft.Json.Converters.StringEnumConverter))]').calledOnce.should.be.ok;
            mockFileWriter.writeLine.withArgs(0, '[System.Text.Json.Serialization.JsonConverter(typeof(System.Text.Json.Serialization.JsonStringEnumConverter))]').called.should.not.be.ok;
        });
    });

    describe('visitClassDeclaration', () => {
        let param;
        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };
        });
        it('should write the class opening and close', () => {
            let acceptSpy = sinon.spy();

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);
            mockClassDeclaration.getName.returns('Bob');
            mockClassDeclaration.getNamespace.returns('org.acme');

            csharpVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(6);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '[AccordProject.Concerto.Type(Namespace = "org.acme", Version = null, Name = "Bob")]']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '[System.Text.Json.Serialization.JsonConverter(typeof(AccordProject.Concerto.ConcertoConverterFactorySystem))]']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'public class Bob {']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '[System.Text.Json.Serialization.JsonPropertyName("$class")]']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([1, 'public override string _class { get; } = "undefined";']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '}']);
        });
        it('should write the class opening and close with Newtonsoft.Json', () => {
            let acceptSpy = sinon.spy();

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            let mockClassDeclaration2 = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);
            mockClassDeclaration.getName.returns('Bob');
            mockClassDeclaration.getNamespace.returns('org.acme');
            mockClassDeclaration.getAssignableClassDeclarations.returns([mockClassDeclaration, mockClassDeclaration2]);
            csharpVisitor.visitClassDeclaration(mockClassDeclaration, { ...param, useNewtonsoftJson: true});

            param.fileWriter.writeLine.callCount.should.deep.equal(6);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '[AccordProject.Concerto.Type(Namespace = "org.acme", Version = null, Name = "Bob")]']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '[Newtonsoft.Json.JsonConverter(typeof(AccordProject.Concerto.ConcertoConverterNewtonsoft))]']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'public class Bob {']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '[Newtonsoft.Json.JsonProperty("$class")]']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([1, 'public override string _class { get; } = "undefined";']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '}']);
        });
        it('should write the class opening and close with abstract and super type', () => {
            let acceptSpy = sinon.spy();

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);
            mockClassDeclaration.getName.returns('Bob');
            mockClassDeclaration.getNamespace.returns('org.acme');
            mockClassDeclaration.isAbstract.returns(true);
            mockClassDeclaration.getSuperType.returns('org.acme.Person');

            csharpVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(6);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '[AccordProject.Concerto.Type(Namespace = "org.acme", Version = null, Name = "Bob")]']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '[System.Text.Json.Serialization.JsonConverter(typeof(AccordProject.Concerto.ConcertoConverterFactorySystem))]']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'public abstract class Bob : Person {']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '[System.Text.Json.Serialization.JsonPropertyName("$class")]']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([1, 'public override string _class { get; } = "undefined";']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '}']);
        });
        it('should write the class opening and close with abstract and super type, with explicit System.Text.Json flag', () => {
            let acceptSpy = sinon.spy();

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);
            mockClassDeclaration.getName.returns('Bob');
            mockClassDeclaration.getNamespace.returns('org.acme');
            mockClassDeclaration.isAbstract.returns(true);
            mockClassDeclaration.getSuperType.returns('org.acme.Person');

            csharpVisitor.visitClassDeclaration(mockClassDeclaration, { ...param, useSystemTextJson: true });

            param.fileWriter.writeLine.callCount.should.deep.equal(6);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '[AccordProject.Concerto.Type(Namespace = "org.acme", Version = null, Name = "Bob")]']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '[System.Text.Json.Serialization.JsonConverter(typeof(AccordProject.Concerto.ConcertoConverterFactorySystem))]']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'public abstract class Bob : Person {']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '[System.Text.Json.Serialization.JsonPropertyName("$class")]']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([1, 'public override string _class { get; } = "undefined";']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '}']);
        });
        it('should write the class opening and close with abstract and super type, with both serializer flags', () => {
            let acceptSpy = sinon.spy();

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);
            mockClassDeclaration.getName.returns('Bob');
            mockClassDeclaration.getNamespace.returns('org.acme');
            mockClassDeclaration.isAbstract.returns(true);
            mockClassDeclaration.getSuperType.returns('org.acme.Person');

            csharpVisitor.visitClassDeclaration(mockClassDeclaration, { ...param, useSystemTextJson: true, useNewtonsoftJson: true });

            param.fileWriter.writeLine.callCount.should.deep.equal(8);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '[AccordProject.Concerto.Type(Namespace = "org.acme", Version = null, Name = "Bob")]']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '[System.Text.Json.Serialization.JsonConverter(typeof(AccordProject.Concerto.ConcertoConverterFactorySystem))]']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, '[Newtonsoft.Json.JsonConverter(typeof(AccordProject.Concerto.ConcertoConverterNewtonsoft))]']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([0, 'public abstract class Bob : Person {']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([1, '[System.Text.Json.Serialization.JsonPropertyName("$class")]']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([1, '[Newtonsoft.Json.JsonProperty("$class")]']);
            param.fileWriter.writeLine.getCall(6).args.should.deep.equal([1, 'public override string _class { get; } = "undefined";']);
            param.fileWriter.writeLine.getCall(7).args.should.deep.equal([0, '}']);
        });
        it('should write the class opening and close with virtual modifier for base class', () => {
            let acceptSpy = sinon.spy();

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);
            mockClassDeclaration.getName.returns('Concept');
            mockClassDeclaration.getNamespace.returns('concerto');
            mockClassDeclaration.getFullyQualifiedName.returns('concerto.Concept');
            mockClassDeclaration.isAbstract.returns(true);

            csharpVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(6);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '[AccordProject.Concerto.Type(Namespace = "concerto", Version = null, Name = "Concept")]']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '[System.Text.Json.Serialization.JsonConverter(typeof(AccordProject.Concerto.ConcertoConverterFactorySystem))]']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'public abstract class Concept {']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '[System.Text.Json.Serialization.JsonPropertyName("$class")]']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([1, 'public virtual string _class { get; } = "concerto.Concept";']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '}']);
        });
        it('should write the class opening and close with virtual modifier for base versioned class', () => {
            let acceptSpy = sinon.spy();

            let mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);
            mockClassDeclaration.isClassDeclaration.returns(true);
            mockClassDeclaration.getOwnProperties.returns([{
                accept: acceptSpy
            },
            {
                accept: acceptSpy
            }]);
            mockClassDeclaration.getName.returns('Concept');
            mockClassDeclaration.getNamespace.returns('concerto@1.0.0');
            mockClassDeclaration.getFullyQualifiedName.returns('concerto@1.0.0.Concept');
            mockClassDeclaration.isAbstract.returns(true);

            csharpVisitor.visitClassDeclaration(mockClassDeclaration, param);

            param.fileWriter.writeLine.callCount.should.deep.equal(6);
            param.fileWriter.writeLine.getCall(0).args.should.deep.equal([0, '[AccordProject.Concerto.Type(Namespace = "concerto", Version = "1.0.0", Name = "Concept")]']);
            param.fileWriter.writeLine.getCall(1).args.should.deep.equal([0, '[System.Text.Json.Serialization.JsonConverter(typeof(AccordProject.Concerto.ConcertoConverterFactorySystem))]']);
            param.fileWriter.writeLine.getCall(2).args.should.deep.equal([0, 'public abstract class Concept {']);
            param.fileWriter.writeLine.getCall(3).args.should.deep.equal([1, '[System.Text.Json.Serialization.JsonPropertyName("$class")]']);
            param.fileWriter.writeLine.getCall(4).args.should.deep.equal([1, 'public virtual string _class { get; } = "concerto@1.0.0.Concept";']);
            param.fileWriter.writeLine.getCall(5).args.should.deep.equal([0, '}']);
        });
    });

    describe('visitScalarField', () => {
        let param;
        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };
        });

        it('should write a line for scalar field of type UUID with dotnet type Guid', () => {
            const mockField = sinon.createStubInstance(Field);
            mockField.isPrimitive.returns(false);
            mockField.getName.returns('someId');
            mockField.getType.returns('UUID');
            mockField.isArray.returns(false);
            mockField.isTypeScalar.returns(true);
            mockField.getFullyQualifiedTypeName.returns('concerto.scalar@1.0.0.UUID');

            const mockScalarField = sinon.createStubInstance(Field);
            mockScalarField.getType.returns('String');
            mockScalarField.getName.returns('someId');
            mockField.getScalarField.returns(mockScalarField);

            csharpVisitor.visitScalarField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'public UUID someId { get; set; }').calledOnce.should.be.ok;
        });

        it('should write a line for scalar optional field of type UUID with dotnet type nullable Guid', () => {
            const mockField = sinon.createStubInstance(Field);
            mockField.isPrimitive.returns(false);
            mockField.getName.returns('someId');
            mockField.getType.returns('UUID');
            mockField.isArray.returns(false);
            mockField.isTypeScalar.returns(true);

            mockField.getFullyQualifiedTypeName.returns('concerto.scalar@1.0.0.UUID');

            const mockScalarField = sinon.createStubInstance(Field);
            mockScalarField.getType.returns('String');
            mockScalarField.getName.returns('someId');
            mockScalarField.isOptional.returns(true);
            mockField.getScalarField.returns(mockScalarField);

            csharpVisitor.visitScalarField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'public UUID? someId { get; set; }').calledOnce.should.be.ok;
        });

        it('should write a line for scalar field of type UUID from org specific namespace with scalar alias name', () => {
            const mockField = sinon.createStubInstance(Field);
            mockField.isPrimitive.returns(false);
            mockField.getName.returns('someId');
            mockField.getType.returns('UUID');
            mockField.isArray.returns(false);
            mockField.isTypeScalar.returns(true);
            mockField.getFullyQualifiedTypeName.returns('org.acme.scalar@1.0.0.UUID');

            const mockScalarField = sinon.createStubInstance(Field);
            mockScalarField.getType.returns('String');
            mockScalarField.getName.returns('someId');
            mockField.getScalarField.returns(mockScalarField);

            csharpVisitor.visitScalarField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'public UUID someId { get; set; }').calledOnce.should.be.ok;
        });

        it('should write a line for scalar field using the scalar alias name', () => {
            const mockField = sinon.createStubInstance(Field);
            mockField.isPrimitive.returns(false);
            mockField.getName.returns('someId');
            mockField.getType.returns('SSN');
            mockField.isArray.returns(false);
            mockField.isTypeScalar.returns(true);
            mockField.getFullyQualifiedTypeName.returns('org.arg@1.2.3.SSN');

            const mockScalarField = sinon.createStubInstance(Field);
            mockScalarField.getType.returns('String');
            mockScalarField.getName.returns('someId');
            mockField.getScalarField.returns(mockScalarField);

            csharpVisitor.visitScalarField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'public SSN someId { get; set; }').calledOnce.should.be.ok;
        });
    });

    describe('visitField', () => {
        let param;
        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };
            sandbox.restore();
            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return false;
            });

        });

        it('should write a line for primitive field name and type', () => {
            const mockField = sinon.createStubInstance(Field);
            mockField.isPrimitive.returns(false);
            mockField.getName.returns('name');
            mockField.getType.returns('String');
            mockField.isPrimitive.returns(true);
            csharpVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'public string name { get; set; }').calledOnce.should.be.ok;
        });

        it('should write a line for primitive field name and type, where the field name is reserved in C#', () => {
            const mockField = sinon.createStubInstance(Field);
            mockField.isPrimitive.returns(false);
            mockField.getName.returns('bool');
            mockField.getType.returns('String');
            mockField.isPrimitive.returns(true);
            csharpVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, '[System.Text.Json.Serialization.JsonPropertyName("bool")]').calledOnce.should.be.ok;
            param.fileWriter.writeLine.withArgs(1, 'public string _bool { get; set; }').calledOnce.should.be.ok;
        });

        it('should write a line for an optional enum field name and type', () => {
            const mockField = sinon.createStubInstance(Field);
            mockField.isPrimitive.returns(false);
            mockField.getName.returns('myEnum');
            mockField.getType.returns('Enum');
            mockField.isOptional.returns(true);
            mockField.isTypeEnum.returns(true);
            mockField.getFullyQualifiedTypeName.returns('org.acme@1.0.0.Enum');
            mockField.getParent.returns({ getModelFile: () => null, getIdentifierFieldName: () => undefined, getName: () => undefined });
            csharpVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'public Enum? myEnum { get; set; }').calledOnce.should.be.ok;
        });

        it('should write a line for field name and type thats an array', () => {
            const mockField = sinon.createStubInstance(Field);
            mockField.isPrimitive.returns(false);
            mockField.getName.returns('Bob');
            mockField.getType.returns('Person');
            mockField.isArray.returns(true);

            const mockModelManager = sinon.createStubInstance(ModelManager);
            const mockModelFile = sinon.createStubInstance(ModelFile);
            const mockClassDeclaration = sinon.createStubInstance(ClassDeclaration);

            mockModelManager.getType.returns(mockClassDeclaration);
            mockClassDeclaration.isEnum.returns(false);
            mockModelFile.getModelManager.returns(mockModelManager);
            mockClassDeclaration.getModelFile.returns(mockModelFile);
            mockField.getParent.returns(mockClassDeclaration);
            mockField.getFullyQualifiedTypeName.returns('org.acme@1.0.0.Person');
            csharpVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'public Person[] Bob { get; set; }').calledOnce.should.be.ok;
        });

        it('should write a line for field name and type thats a map of <String, String>', () => {
            const mockField             = sinon.createStubInstance(Field);
            const getType               = sinon.stub();

            mockField.dummy = 'Dummy Value';
            mockField.getModelFile.returns({ getType: getType });

            sandbox.restore();
            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            getType.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('String');
            mockField.getName.returns('Map1');
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            csharpVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'public Dictionary<string, string> Map1 { get; set; }').calledOnce.should.be.ok;
        });

        it('should write a line for field name and type thats a map of <String, Concept>', () => {
            const mockField             = sinon.createStubInstance(Field);
            const getType               = sinon.stub();

            mockField.dummy = 'Dummy Value';
            mockField.getModelFile.returns({ getType: getType });

            sandbox.restore();
            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });
            sandbox.stub(ModelUtil, 'isScalar').callsFake(() => {
                return false;
            });

            let mockMapDeclaration      = sinon.createStubInstance(MapDeclaration);
            let modelFile               = sinon.createStubInstance(ModelFile);
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            mockField.getModelFile.returns(modelFile);
            modelFile.getType.returns(mockMapDeclaration);

            getType.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('Concept');
            mockField.getName.returns('Map1');
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType, getParent: () => null });
            mockMapDeclaration.getModelFile.returns(modelFile);

            csharpVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'public Dictionary<string, Concept> Map1 { get; set; }').calledOnce.should.be.ok;
        });

        it('should write a line for field name and type thats a map of <String, DateTime>', () => {
            const mockField             = sinon.createStubInstance(Field);
            const getType               = sinon.stub();

            mockField.dummy = 'Dummy Value';
            mockField.getModelFile.returns({ getType: getType });

            sandbox.restore();
            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            let mockMapDeclaration      = sinon.createStubInstance(MapDeclaration);
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            getType.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('DateTime');
            mockField.getName.returns('Map1');
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            csharpVisitor.visitField(mockField, param);
            param.fileWriter.writeLine.withArgs(1, 'public Dictionary<string, System.DateTime> Map1 { get; set; }').calledOnce.should.be.ok;
        });

        it('should write required for non-optional map fields when required flag is enabled', () => {
            const mockField             = sinon.createStubInstance(Field);
            const getType               = sinon.stub();

            mockField.getModelFile.returns({ getType: getType });

            sandbox.restore();
            sandbox.stub(ModelUtil, 'isMap').callsFake(() => {
                return true;
            });

            const mockMapDeclaration    = sinon.createStubInstance(MapDeclaration);
            const getKeyType            = sinon.stub();
            const getValueType          = sinon.stub();

            getType.returns(mockMapDeclaration);
            getKeyType.returns('String');
            getValueType.returns('String');
            mockField.getName.returns('Map1');
            mockField.isOptional.returns(false);
            mockMapDeclaration.getName.returns('Map1');
            mockMapDeclaration.isMapDeclaration.returns(true);
            mockMapDeclaration.getKey.returns({ getType: getKeyType });
            mockMapDeclaration.getValue.returns({ getType: getValueType });

            csharpVisitor.visitField(mockField, { ...param, useRequiredForNonOptionalReferenceTypes: true });
            param.fileWriter.writeLine.withArgs(1, 'public required Dictionary<string, string> Map1 { get; set; }').calledOnce.should.be.ok;
        });
    });

    describe('visitEnumValueDeclaration', () => {
        it('should write a line with the name of the enum value', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockEnumValueDeclaration = sinon.createStubInstance(EnumValueDeclaration);
            mockEnumValueDeclaration.isEnumValue.returns(true);
            mockEnumValueDeclaration.getName.returns('Bob');

            csharpVisitor.visitEnumValueDeclaration(mockEnumValueDeclaration, param);
            param.fileWriter.writeLine.withArgs(2, 'Bob,').calledOnce.should.be.ok;
        });

        it('should prefix reserved keyword enum values with underscore and add EnumMember attribute', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockEnumValueDeclaration = sinon.createStubInstance(EnumValueDeclaration);
            mockEnumValueDeclaration.isEnumValue.returns(true);
            mockEnumValueDeclaration.getName.returns('event');

            csharpVisitor.visitEnumValueDeclaration(mockEnumValueDeclaration, param);
            param.fileWriter.writeLine.withArgs(1, '[System.Runtime.Serialization.EnumMember(Value = "event")]').calledOnce.should.be.ok;
            param.fileWriter.writeLine.withArgs(2, '_event,').calledOnce.should.be.ok;
        });

        it('should not add EnumMember attribute for non-reserved enum values', () => {
            let param = {
                fileWriter: mockFileWriter
            };

            let mockEnumValueDeclaration = sinon.createStubInstance(EnumValueDeclaration);
            mockEnumValueDeclaration.isEnumValue.returns(true);
            mockEnumValueDeclaration.getName.returns('Active');

            csharpVisitor.visitEnumValueDeclaration(mockEnumValueDeclaration, param);
            param.fileWriter.writeLine.withArgs(2, 'Active,').calledOnce.should.be.ok;
            param.fileWriter.writeLine.withArgs(1, sinon.match(/EnumMember/)).called.should.not.be.ok;
        });
    });

    describe('visitRelationship', () => {
        let param;
        beforeEach(() => {
            param = {
                fileWriter: mockFileWriter
            };
        });
        it('should write a line for field name and type', () => {
            let mockRelationship = sinon.createStubInstance(RelationshipDeclaration);
            mockRelationship.isRelationship.returns(true);
            mockRelationship.getName.returns('Bob');
            mockRelationship.getType.returns('Person');
            mockRelationship.getFullyQualifiedTypeName.returns('org.acme@1.0.0.Person');
            mockRelationship.getParent.returns({ getModelFile: () => null, getName: () => undefined });
            csharpVisitor.visitRelationship(mockRelationship, param);

            param.fileWriter.writeLine.withArgs(1, 'public Person Bob { get; set; }').calledOnce.should.be.ok;
        });

        it('should write a line for field name and type thats an array', () => {
            let mockField = sinon.createStubInstance(Field);
            mockField.isField.returns(true);
            mockField.getName.returns('Bob');
            mockField.getType.returns('Person');
            mockField.isArray.returns(true);
            mockField.getFullyQualifiedTypeName.returns('org.acme@1.0.0.Person');
            mockField.getParent.returns({ getModelFile: () => null, getName: () => undefined });
            csharpVisitor.visitRelationship(mockField, param);

            param.fileWriter.writeLine.withArgs(1, 'public Person[] Bob { get; set; }').calledOnce.should.be.ok;
        });
    });

    describe('toCSharpType', () => {
        it('should return System.DateTime for DateTime', () => {
            csharpVisitor.toCSharpType('DateTime').should.deep.equal('System.DateTime');
        });
        it('should return boolean for Boolean', () => {
            csharpVisitor.toCSharpType('Boolean').should.deep.equal('bool');
        });
        it('should return string for String', () => {
            csharpVisitor.toCSharpType('String').should.deep.equal('string');
        });
        it('should return double for Double', () => {
            csharpVisitor.toCSharpType('Double').should.deep.equal('double');
        });
        it('should return number for Long', () => {
            csharpVisitor.toCSharpType('Long').should.deep.equal('long');
        });
        it('should return number for Integer', () => {
            csharpVisitor.toCSharpType('Integer').should.deep.equal('int');
        });
        it('should return Guid for Scalar type UUID', () => {
            csharpVisitor.toCSharpType('concerto.scalar.UUID').should.deep.equal('System.Guid');
        });
        csharpBuiltInTypes.forEach(builtInType => {
            it('should return ' + builtInType + ' for ' + builtInType, () => {
                csharpVisitor.toCSharpType(builtInType).should.deep.equal(builtInType);
            });
        });
        it('should return passed in type by default', () => {
            csharpVisitor.toCSharpType('Penguin').should.deep.equal('Penguin');
        });
    });

    describe('toCSharpIdentifier and identifier escaping', () => {
        it('should sanitize dollar signs in identifier names', () => {
            csharpVisitor.toCSharpIdentifier(undefined, '$class', { pascalCase: true }).should.equal('_Class');
            csharpVisitor.toCSharpIdentifier(undefined, '$class', { pascalCase: false }).should.equal('_class');
            csharpVisitor.toCSharpIdentifier(undefined, '$$prop', { pascalCase: true }).should.equal('_Prop');
            csharpVisitor.toCSharpIdentifier(undefined, '$$prop', { pascalCase: false }).should.equal('_prop');
            csharpVisitor.toCSharpIdentifier(undefined, 'prop$one', { pascalCase: true }).should.equal('PropOne');
            csharpVisitor.toCSharpIdentifier(undefined, 'prop$one', { pascalCase: false }).should.equal('prop_one');
            csharpVisitor.toCSharpIdentifier(undefined, '$prop$one', { pascalCase: true }).should.equal('_PropOne');
            csharpVisitor.toCSharpIdentifier(undefined, '$prop$one', { pascalCase: false }).should.equal('_prop_one');
            csharpVisitor.toCSharpIdentifier(undefined, '$Color$Type', { pascalCase: true }).should.equal('_ColorType');
            csharpVisitor.toCSharpIdentifier(undefined, '$RED$', { pascalCase: true }).should.equal('_Red');
            csharpVisitor.toCSharpIdentifier(undefined, 'GREEN$BLUE', { pascalCase: true }).should.equal('GreenBlue');
        });

        it('should sanitize dollar signs in class, field, enum, and relationship declarations', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`namespace org.test@1.0.0
enum $Color$Type {
    o $RED$
    o GREEN$BLUE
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
            csharpVisitor.visit(modelManager, { fileWriter, pascalCase: true });
            const file = fileWriter.getFilesInMemory().get('org.test@1.0.0.cs');

            file.should.contain('public enum _ColorType');
            file.should.contain('_Red,');
            file.should.contain('GreenBlue,');
            file.should.contain('public class _SuperBase : Asset');
            file.should.contain('public class _SubClass : _SuperBase');
            file.should.contain('public string _PropOne { get; set; }');
            file.should.contain('public string _PropTwo { get; set; }');
            file.should.contain('public _ColorType Color { get; set; }');
            file.should.contain('public _SuperBase _RelTarget { get; set; }');
            file.should.contain('[System.Text.Json.Serialization.JsonPropertyName("$prop$one")]');
            file.should.contain('[System.Text.Json.Serialization.JsonPropertyName("$$prop$$two")]');
            file.should.contain('[System.Text.Json.Serialization.JsonPropertyName("$rel$target")]');

            // Verify no $ appears outside string literals in the file
            const withoutStringLiterals = file.replace(/"[^"]*"/g, '');
            withoutStringLiterals.should.not.contain('$');
        });

        it('should sanitize enum default values matching declared member names', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`namespace org.test@1.0.0
enum $Color$Type {
    o $RED$
    o GREEN$BLUE
}
concept Container {
    o $Color$Type color1 default="$RED$"
    o $Color$Type color2 default="GREEN$BLUE"
}`);
            const fileWriter1 = new InMemoryWriter();
            csharpVisitor.visit(modelManager, { fileWriter: fileWriter1, pascalCase: true });
            const file1 = fileWriter1.getFilesInMemory().get('org.test@1.0.0.cs');
            file1.should.contain('public _ColorType Color1 { get; set; } = _ColorType._Red;');
            file1.should.contain('public _ColorType Color2 { get; set; } = _ColorType.GreenBlue;');

            const fileWriter2 = new InMemoryWriter();
            csharpVisitor.visit(modelManager, { fileWriter: fileWriter2, pascalCase: false });
            const file2 = fileWriter2.getFilesInMemory().get('org.test@1.0.0.cs');
            file2.should.contain('public _Color_Type color1 { get; set; } = _Color_Type._RED_;');
            file2.should.contain('public _Color_Type color2 { get; set; } = _Color_Type.GREEN_BLUE;');
        });

        it('should disambiguate properties that collide with enclosing type after $ sanitization', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`namespace org.test@1.0.0
concept $Foo$Bar {
    o String $Foo_Bar
}`);
            const fileWriter = new InMemoryWriter();
            csharpVisitor.visit(modelManager, { fileWriter, pascalCase: false });
            const file = fileWriter.getFilesInMemory().get('org.test@1.0.0.cs');

            file.should.contain('public class _Foo_Bar : Concept');
            file.should.contain('public string __Foo_Bar { get; set; }');
            file.should.contain('[System.Text.Json.Serialization.JsonPropertyName("$Foo_Bar")]');
        });

        it('should normalize cross-namespace type references consistently in fields, relationships, and enum defaults', () => {
            const modelManager = new ModelManager();
            modelManager.addCTOModel(`namespace org.other@1.0.0
enum $$Color {
    o $RED$
}
asset $$Target identified by id {
    o String id
}`);
            modelManager.addCTOModel(`namespace org.test@1.0.0
import org.other@1.0.0.{ $$Color, $$Target }
concept Consumer {
    o $$Target targetField
    o $$Color colorField default="$RED$"
    --> $$Target targetRel
}`);
            const fwFalse = new InMemoryWriter();
            csharpVisitor.visit(modelManager, { fileWriter: fwFalse, pascalCase: false });
            const otherFalse = fwFalse.getFilesInMemory().get('org.other@1.0.0.cs');
            const testFalse = fwFalse.getFilesInMemory().get('org.test@1.0.0.cs');

            otherFalse.should.contain('public enum _Color');
            otherFalse.should.contain('public class _Target : Asset');
            testFalse.should.contain('public org.other._Target targetField { get; set; }');
            testFalse.should.contain('public org.other._Color colorField { get; set; } = org.other._Color._RED_;');
            testFalse.should.contain('public org.other._Target targetRel { get; set; }');

            const fwTrue = new InMemoryWriter();
            csharpVisitor.visit(modelManager, { fileWriter: fwTrue, pascalCase: true });
            const otherTrue = fwTrue.getFilesInMemory().get('org.other@1.0.0.cs');
            const testTrue = fwTrue.getFilesInMemory().get('org.test@1.0.0.cs');

            otherTrue.should.contain('public enum _Color');
            otherTrue.should.contain('public class _Target : Asset');
            testTrue.should.contain('public Org.Other._Target TargetField { get; set; }');
            testTrue.should.contain('public Org.Other._Color ColorField { get; set; } = Org.Other._Color._Red;');
            testTrue.should.contain('public Org.Other._Target TargetRel { get; set; }');
        });
    });
});

