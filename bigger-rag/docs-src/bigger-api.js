/**
 * Bigger's engine as the page loads it (bigger.js, bundled from the engine repo, unchanged). The demo uses it only through
 * these calls. The same functions sit behind the command-line door kb.ts: ask, tell, query, helper, words, teach, takeback.
 * @namespace Bigger
 */
/**
 * The engine: reads one line of English against a world. A statement is learned; a question is answered.
 * @name engine
 * @memberof Bigger
 * @type {Object}
 * @property {function(string, Object, Object): Object} execute reads one line: returns {did, said, why, asks, guesses, trace}
 * @property {function(): Object} newWorld an empty world
 */
/**
 * The brain Bigger wakes with: letters, sounds, links and its built-in words.
 * @name brain
 * @memberof Bigger
 * @type {Object}
 */
/**
 * Bigger's school lessons (preschool units and subjects), each {line, source}. Read before any user text.
 * @name baseLessons
 * @memberof Bigger
 * @type {Array.<Object>}
 */
/**
 * Runs every lesson through the engine, then the pack (the user's lines) on top, as one story.
 * @function buildWorld
 * @memberof Bigger
 * @param {Object} engine
 * @param {Object} brain
 * @param {Object[]} lessons school lines
 * @param {Object[]} [pack] the user's lines, each {line, source}
 * @returns {{W: Object, taught: Map<string, Object>}} the world, and for each word the line that taught it
 */
/**
 * Asks Bigger one question. A question that uses a word Bigger doesn't hold gets a question back, never a guess.
 * @function askKB
 * @memberof Bigger
 * @param {Object} engine
 * @param {Object} brain
 * @param {Object} world from buildWorld
 * @param {string} question
 * @param {string} engineSource
 * @returns {{status: 'clear'|'guess'|'question', said: string, because: string, guesses: string[], asks: string[], sources: Object[], failedWords: string[]}}
 */
/**
 * Everything Bigger holds, as sentences: told (what lines said) and follows (what it works out by its chains, with because).
 * @function knows
 * @memberof Bigger
 * @param {Object} W the world
 * @returns {{told: Array.<string>, follows: Array.<Object>}} follows items are {s, because}
 */
/**
 * The words a question may use: every word Bigger holds, with other names and forms.
 * @function allowedWords
 * @memberof Bigger
 * @param {Object} world
 * @param {string} engineSource
 * @returns {Set<string>}
 */
/**
 * Query helper: marks the words of a question Bigger doesn't hold and offers the closest words it does hold.
 * @function queryHelper
 * @memberof Bigger
 * @param {Object} world
 * @param {string} engineSource
 * @param {string} question
 * @returns {{ready: boolean, unknown: Array.<{word: string, closest: Array.<string>}>, allowed: Object}}
 */
