import test from 'node:test';
import * as T from '../site/js/theory.js';
import { WEEKS } from '../site/js/curriculum.js';
import * as Q from '../site/js/quiz.js';
import * as D from '../site/js/chords.js';
import { cases } from './theory.cases.mjs';
for (const [name, fn] of Object.entries(cases(T, WEEKS, Q, D))) test(name, fn);
