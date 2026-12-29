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
const fs = require('fs');
const path = require('path');
const { Factory, ModelManager, Serializer } = require('@accordproject/concerto-core');

const inferModel = require('../../../../lib/codegen/fromjson/cto/inferModel.js');

describe('inferModel', function () {
    beforeEach(() => {
    });

    it('should generate Concerto', () => {
        const json = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../cto/data/full.json'), 'utf8'));
        const expectedCto = fs.readFileSync(path.resolve(__dirname, '../cto/data/full.cto'), 'utf8');
        const cto = inferModel('org.acme@1.0.0', 'Root', json);
        cto.should.equal(expectedCto);
    });

    describe('values that differ between array items', () => {
        const inferAndValidate = (json) => {
            const cto = inferModel('org.acme@1.0.0', 'Root', json);
            const modelManager = new ModelManager();
            modelManager.addCTOModel(cto, 'model.cto');
            // Throws an error if the model doesn't accept the JSON it was inferred from
            new Serializer(new Factory(modelManager), modelManager)
                .fromJSON({ $class: 'org.acme@1.0.0.Root', ...json });
            return cto.split('\n').filter(line => line.trim().startsWith('o ')).map(line => line.trim());
        };

        [
            ['a field that some items don\'t have', { items: [{ a: 1 }, { a: 2, b: 'x' }] }, ['o Items[] items', 'o Integer a', 'o String b optional']],
            ['a field that is null in a later item', { items: [{ a: 1 }, { a: null }] }, ['o Items[] items', 'o Integer a optional']],
            ['a field that is null in the first item', { items: [{ a: null }, { a: 1 }] }, ['o Items[] items', 'o Integer a optional']],
            ['a field with integers and doubles', { items: [{ a: 1.5 }, { a: 2 }] }, ['o Items[] items', 'o Double a']],
            ['an array with integers and doubles', { values: [1, 2.5] }, ['o Double[] values']],
            ['an array with dates and other strings', { values: ['2020-01-01T00:00:00Z', 'unknown'] }, ['o String[] values']],
            ['nested objects', { items: [{ a: { x: 1 } }, { a: { y: 2 } }] }, ['o Items[] items', 'o A a', 'o Integer x optional', 'o Integer y optional']],
            ['nested arrays of objects', { items: [{ a: [] }, { a: [{ x: 1 }] }, {}] }, ['o Items[] items', 'o A[] a optional', 'o Integer x']],
            ['a small number', { value: 1e-7 }, ['o Double value']],
        ].forEach(([title, json, expected]) => {
            it(`should accept ${title}`, () => {
                inferAndValidate(json).should.deep.equal(expected);
            });
        });

        it('should not read inherited properties for a missing field', () => {
            const cto = inferModel('org.acme@1.0.0', 'Root', { items: [{ constructor: 'a', toString: 'b' }, {}] });
            cto.should.include('o String constructor optional');
            cto.should.include('o String toString optional');
            cto.should.not.include('concept Constructor');
        });
    });
});
