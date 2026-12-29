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
const { expect } = require('expect');

const fs = require('fs');
const path = require('path');
const Printer = require('@accordproject/concerto-cto').Printer;

const OpenApiVisitor = require(
    '../../../../lib/codegen/fromOpenApi/cto/openApiVisitor'
);
const { OpenApiDefinition } = require(
    '../../../../lib/codegen/fromOpenApi/cto/openApiClasses'
);

const openApiVisitor = new OpenApiVisitor();
const openApiVisitorParameters = {
    metaModelNamespace: 'concerto.metamodel@1.0.0',
    namespace: 'com.test@1.0.0',
};

describe('OpenApiVisitor', function () {
    it(
        'should generate a Concerto JSON and CTO from an OpenAPI definition',
        async () => {
            const openApiDefinition = JSON.parse(
                fs.readFileSync(
                    path.resolve(
                        __dirname, '../cto/data/openApiDefinition.json'
                    ), 'utf8'
                )
            );
            const desiredConcertoJsonModelString = fs.readFileSync(
                path.resolve(
                    __dirname, '../cto/data/concertoJsonModel.json'
                ), 'utf8'
            );
            const desiredConcertoModel = fs.readFileSync(
                path.resolve(
                    __dirname, '../cto/data/concertoModel.cto'
                ), 'utf8'
            );

            const openApiDefinitionClass = new OpenApiDefinition(openApiDefinition);

            const inferredConcertoJsonModel = openApiDefinitionClass.accept(
                openApiVisitor, openApiVisitorParameters
            );

            const inferredConcertoModel = Printer.toCTO(
                inferredConcertoJsonModel.models[0]
            );

            assert.equal(
                JSON.stringify(inferredConcertoJsonModel, null, 4) + '\n',
                desiredConcertoJsonModelString
            );

            assert.equal(
                inferredConcertoModel + '\n',
                desiredConcertoModel
            );
        }
    );

    it(
        'should generate a Concerto JSON and CTO from a Stripe OpenAPI definition (small)',
        async () => {
            const smallStripeOpenApiDefinition = JSON.parse(
                fs.readFileSync(
                    path.resolve(
                        __dirname, '../cto/data/smallStripeOpenApiDefinition.json'
                    ), 'utf8'
                )
            );
            const desiredConcertoJsonModelString = fs.readFileSync(
                path.resolve(
                    __dirname, '../cto/data/smallStripeConcertoJsonModel.json'
                ), 'utf8'
            );
            const desiredConcertoModel = fs.readFileSync(
                path.resolve(
                    __dirname, '../cto/data/smallStripeConcertoModel.cto'
                ), 'utf8'
            );

            const inferredConcertoJsonModel = OpenApiVisitor
                .parse(smallStripeOpenApiDefinition)
                .accept(
                    openApiVisitor, openApiVisitorParameters
                );

            const inferredConcertoModel = Printer.toCTO(
                inferredConcertoJsonModel.models[0]
            );

            assert.equal(
                JSON.stringify(inferredConcertoJsonModel, null, 4) + '\n',
                desiredConcertoJsonModelString
            );

            assert.equal(
                inferredConcertoModel + '\n',
                desiredConcertoModel
            );
        }
    );

    it(
        'should generate a Concerto JSON and CTO from a Stripe OpenAPI definition (full)',
        async () => {
            const fullStripeOpenApiDefinition = JSON.parse(
                fs.readFileSync(
                    path.resolve(
                        __dirname, '../cto/data/fullStripeOpenApiDefinition.json'
                    ), 'utf8'
                )
            );
            const desiredConcertoJsonModelString = fs.readFileSync(
                path.resolve(
                    __dirname, '../cto/data/fullStripeConcertoJsonModel.json'
                ), 'utf8'
            );
            const desiredConcertoModel = fs.readFileSync(
                path.resolve(
                    __dirname, '../cto/data/fullStripeConcertoModel.cto'
                ), 'utf8'
            );

            const inferredConcertoJsonModel = OpenApiVisitor
                .parse(fullStripeOpenApiDefinition)
                .accept(
                    openApiVisitor, openApiVisitorParameters
                );

            const inferredConcertoModel = Printer.toCTO(
                inferredConcertoJsonModel.models[0]
            );

            assert.equal(
                JSON.stringify(inferredConcertoJsonModel, null, 4),
                desiredConcertoJsonModelString
            );

            assert.equal(
                inferredConcertoModel,
                desiredConcertoModel
            );
        }
    );

    it(
        'should generate a Concerto JSON and CTO from a Workday OpenAPI definition',
        async () => {
            const openApiDefinition = JSON.parse(
                fs.readFileSync(
                    path.resolve(
                        __dirname, '../cto/data/workday_recruiting_v3.json'
                    ), 'utf8'
                )
            );
            const inferredConcertoJsonModel = OpenApiVisitor
                .parse(openApiDefinition)
                .accept(
                    openApiVisitor, openApiVisitorParameters
                );

            expect(inferredConcertoJsonModel).toMatchSnapshot();

            const inferredConcertoModel = Printer.toCTO(
                inferredConcertoJsonModel.models[0]
            );
            expect(inferredConcertoModel).toMatchSnapshot();
        }
    );

    describe('exclusive limits of OpenAPI 3.0, which are booleans', () => {
        const inferField = (schema) => {
            const inferredConcertoJsonModel = OpenApiVisitor
                .parse({
                    openapi: '3.0.0',
                    info: { title: 'Test', version: '1.0.0' },
                    paths: {},
                    components: {
                        schemas: {
                            Item: { type: 'object', properties: { value: schema }, required: ['value'] },
                        },
                    },
                })
                .accept(openApiVisitor, openApiVisitorParameters);
            const cto = Printer.toCTO(inferredConcertoJsonModel.models[0]);
            return cto.split('\n').find(line => line.includes(' value')).trim();
        };

        [
            [{ type: 'integer', minimum: 0, exclusiveMinimum: true, maximum: 10, exclusiveMaximum: true }, 'o Integer value range=[0,10]'],
            [{ type: 'number', minimum: 0, exclusiveMinimum: true, maximum: 10, exclusiveMaximum: true }, 'o Double value range=[0.0,10.0]'],
            [{ type: 'number', maximum: 10, exclusiveMaximum: false }, 'o Double value range=[,10.0]'],
        ].forEach(([schema, expected]) => {
            it(`should generate ${expected}`, () => {
                inferField(schema).should.equal(expected);
            });
        });
    });
});
