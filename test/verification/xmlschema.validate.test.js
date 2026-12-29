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

const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { dir } = require('tmp-promise');

const { ModelManager } = require('@accordproject/concerto-core');
const { FileWriter } = require('@accordproject/concerto-util');
const XmlSchemaVisitor = require('../../lib/codegen/fromcto/xmlschema/xmlschemavisitor.js');

const {
    CASES,
    getSkipReason,
    createModelManager,
    applyVerificationEnv,
} = require('./cases.js');

const XSD_META_SCHEMA_PATH = process.env.XMLSCHEMA_META_SCHEMA || '/usr/local/share/XMLSchema.xsd';
const XSD_META_SCHEMA_URL = 'http://www.w3.org/2001/XMLSchema.xsd';

// xmllint exit statuses
const XMLLINT_VALIDATION_ERROR = 3;
const XMLLINT_SCHEMA_COMPILE_ERROR = 5;

/**
 * Return a skip reason when xmllint is not available.
 * @returns {string|null} skip reason or null when xmllint is available
 */
function getXmllintSkipReason() {
    const version = spawnSync('xmllint', ['--version'], { encoding: 'utf-8' });
    if (version.error || version.status !== 0) {
        return 'xmllint (libxml2) not installed';
    }
    return null;
}

const XMLLINT_SKIP_REASON = getXmllintSkipReason();

/**
 * Resolve the W3C XML Schema for Schemas used by xmllint --schema.
 * @returns {string} path or URL to the meta-schema
 */
function resolveXsdMetaSchema() {
    if (fs.existsSync(XSD_META_SCHEMA_PATH)) {
        return XSD_META_SCHEMA_PATH;
    }
    return XSD_META_SCHEMA_URL;
}

/**
 * Validate an XML document against a schema with xmllint.
 * @param {string} schema path to the schema
 * @param {string} document path to the XML document
 * @returns {{status: number, output: string}} the exit status and output of xmllint
 */
function validateWithSchema(schema, document) {
    const result = spawnSync('xmllint', ['--noout', '--schema', schema, document], { encoding: 'utf-8' });
    return { status: result.status, output: `${result.stdout}${result.stderr}`.trim() };
}

/**
 * Generate XML Schema from a model and verify each .xsd with xmllint --schema.
 * @param {ModelManager} modelManager populated model manager
 * @param {object} [visitorOptions] options passed to XmlSchemaVisitor
 */
async function verifyXmlSchemaValid(modelManager, visitorOptions = {}) {
    const { path: outputDir, cleanup } = await dir({ unsafeCleanup: true });
    const metaSchema = resolveXsdMetaSchema();

    try {
        modelManager.accept(new XmlSchemaVisitor(), {
            fileWriter: new FileWriter(outputDir),
            ...visitorOptions,
        });

        const xsdFiles = fs.readdirSync(outputDir)
            .filter((name) => name.endsWith('.xsd'))
            .map((name) => path.join(outputDir, name));

        if (xsdFiles.length === 0) {
            throw new Error('XmlSchemaVisitor produced no .xsd files');
        }

        for (const xsd of xsdFiles) {
            try {
                execFileSync('xmllint', ['--noout', '--schema', metaSchema, xsd], {
                    encoding: 'utf-8',
                    stdio: ['ignore', 'pipe', 'pipe'],
                });
            } catch (err) {
                const details = [err.stdout, err.stderr].filter(Boolean).join('\n').trim();
                throw new Error(`${path.basename(xsd)}: ${details || err.message}`);
            }
        }

        // The meta-schema does not check the values of facets, such as the regex of
        // xs:pattern. xmllint compiles a schema before it validates a document, so
        // validating any document against each schema reports facets it can't compile.
        const document = path.join(outputDir, 'document.xml');
        fs.writeFileSync(document, '<?xml version="1.0"?><document/>');
        for (const xsd of xsdFiles) {
            const { status, output } = validateWithSchema(xsd, document);
            if (status === XMLLINT_SCHEMA_COMPILE_ERROR) {
                throw new Error(`${path.basename(xsd)}: ${output}`);
            }
        }
    } finally {
        await cleanup();
    }
}

describe('verification', function () {
    this.timeout(60000);

    before(function () {
        applyVerificationEnv();
    });

    CASES.forEach(function (testCase) {
        const skipReason = XMLLINT_SKIP_REASON || getSkipReason(testCase, 'xmlschema');
        const title = skipReason
            ? `generated XML Schema from ${testCase.name} validates with xmllint --schema (pending: ${skipReason})`
            : `generated XML Schema from ${testCase.name} validates with xmllint --schema`;
        const run = skipReason ? it.skip : it;

        run(title, async function () {
            const modelManager = createModelManager(testCase);
            await verifyXmlSchemaValid(modelManager, testCase.visitorOptions || {});
        });
    });

    describe('validators', function () {
        const MODEL = `namespace org.acme@1.0.0
scalar SSN extends String regex=/^\\d{3}-\\d{2}-\\d{4}$/
map Scores {
    o SSN
    o Integer
}
concept Person {
    o String name length=[1,10] regex=/^[A-Z]/
    o Integer age range=[0,150]
    o Long id range=[0,9223372036854775807]
    o Double rating range=[0.5,5.0] optional
    o SSN ssn
    o String[] tags regex=/^[a-z]+$/
    o Scores scores optional
}`;

        const PERSON = {
            name: 'Ada',
            age: '36',
            id: '1',
            rating: '4.5',
            ssn: '123-45-6789',
            tags: ['x', 'yz'],
            scores: [['987-65-4321', '7']],
        };

        /**
         * Write a Person as an XML document of the org.acme namespace.
         * @param {object} person the values of the elements of the Person
         * @returns {string} the XML document
         */
        function toXml(person) {
            const escape = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;');
            const element = (name, value) => `<${name}>${escape(value)}</${name}>`;
            const entries = person.scores
                .map(([key, value]) => `<entry>${element('key', key)}${element('value', value)}</entry>`)
                .join('');
            return [
                '<?xml version="1.0"?>',
                '<Person xmlns="org.acme">',
                element('name', person.name),
                element('age', person.age),
                element('id', person.id),
                element('rating', person.rating),
                element('ssn', person.ssn),
                ...person.tags.map((tag) => element('tags', tag)),
                `<scores>${entries}</scores>`,
                '</Person>',
            ].join('\n');
        }

        const ACCEPTED = [
            ['a Person whose values meet every validator', {}],
            ['the bounds of each range', { age: '0', id: '9223372036854775807', rating: '5.0' }],
            ['a name of the minimum length', { name: 'A' }],
            ['a name of the maximum length', { name: 'Abcdefghij' }],
            ['a name with a line break after the character that the regex matches', { name: 'A\nb' }],
        ];

        // each value breaks one validator, so xmllint reports the facet of that validator
        const REJECTED = [
            ['a name that is too short', { name: '' }, 'minLength'],
            ['a name that is too long', { name: 'Abcdefghijk' }, 'maxLength'],
            ['a name that does not match the regex', { name: 'ada' }, 'pattern'],
            ['an age below the range', { age: '-1' }, 'minInclusive'],
            ['an age above the range', { age: '151' }, 'maxInclusive'],
            ['an id below the range', { id: '-1' }, 'minInclusive'],
            ['a rating below the range', { rating: '0.4' }, 'minInclusive'],
            ['an SSN that does not match the regex of the scalar', { ssn: '123-45-678' }, 'pattern'],
            ['an SSN with a suffix that the anchored regex does not allow', { ssn: '123-45-6789x' }, 'pattern'],
            ['an array item that does not match the regex', { tags: ['x', 'Yz'] }, 'pattern'],
            ['a map key that does not match the regex of the scalar', { scores: [['98-765-4321', '7']] }, 'pattern'],
        ];

        let outputDir;
        let cleanup;
        let schema;

        before(async function () {
            if (XMLLINT_SKIP_REASON) {
                return;
            }
            ({ path: outputDir, cleanup } = await dir({ unsafeCleanup: true }));
            const modelManager = new ModelManager();
            modelManager.addCTOModel(MODEL);
            modelManager.accept(new XmlSchemaVisitor(), { fileWriter: new FileWriter(outputDir) });
            schema = path.join(outputDir, 'org.acme@1.0.0.xsd');
        });

        after(async function () {
            if (cleanup) {
                await cleanup();
            }
        });

        /**
         * Validate a Person, with some values replaced, against the generated schema.
         * @param {object} values the values that replace those of PERSON
         * @returns {{status: number, output: string}} the exit status and output of xmllint
         */
        function validatePerson(values) {
            const document = path.join(outputDir, 'person.xml');
            fs.writeFileSync(document, toXml({ ...PERSON, ...values }));
            return validateWithSchema(schema, document);
        }

        const run = XMLLINT_SKIP_REASON ? it.skip : it;
        const pending = XMLLINT_SKIP_REASON ? ` (pending: ${XMLLINT_SKIP_REASON})` : '';

        ACCEPTED.forEach(function ([description, values]) {
            run(`generated XML Schema accepts ${description}${pending}`, function () {
                const { status, output } = validatePerson(values);
                if (status !== 0) {
                    throw new Error(output);
                }
            });
        });

        REJECTED.forEach(function ([description, values, facet]) {
            run(`generated XML Schema rejects ${description}${pending}`, function () {
                const { status, output } = validatePerson(values);
                if (status !== XMLLINT_VALIDATION_ERROR || !output.includes(`[facet '${facet}']`)) {
                    throw new Error(`expected xmllint to report the ${facet} facet, but it exited with ${status}: ${output}`);
                }
            });
        });
    });
});
