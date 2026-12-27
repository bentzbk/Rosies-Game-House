/**
 * Where the dashboard's data comes from. Today there is only made-up data, and changes stay in this page until it reloads.
 *
 * The private version goes here and nothing else has to change: the same two functions, reading and writing Firestore
 * after a Google sign-in. Its records need a path of their own, with a database rule that names the accounts allowed in.
 * Those rules are set in Firebase and tested before any real data goes there. Real data never goes in this repository.
 */
import demo from './demo.js';

export const isDemo = true;
export const read = async () => structuredClone(demo);
export const save = async (_data) => {};
