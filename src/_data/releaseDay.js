// The last date the site shows (#2349): today in UTC, the day of the build.
// Blog posts and news items dated after it wait for the first build on or
// after their date (the daily deploy at 04:15 UTC). SHOW_FUTURE=1 shows them
// all, for a local look at a scheduled post: SHOW_FUTURE=1 npm run serve.
module.exports = process.env.SHOW_FUTURE ? "9999-12-31" : new Date().toISOString().slice(0, 10);
