/**
 * Runs the test suite in a non-UTC timezone.
 *
 * CI runs in UTC, where a value built from the local wall-clock time is equal
 * to the UTC value, so a test that asserts a UTC timestamp cannot tell the two
 * apart. Europe/Berlin is one hour ahead of UTC in November, when the header
 * test freezes the clock, so a local-time regression fails the assertion.
 *
 * Jest gives each test file and each `setupFiles` module its own copy of
 * `process.env`, so an assignment there never reaches the Node process and the
 * timezone does not change. A global setup module runs in the main process, so
 * this assignment applies to the whole suite.
 */
module.exports = () => {
    process.env.TZ = 'Europe/Berlin';
};
