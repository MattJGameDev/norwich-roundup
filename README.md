# Norwich Round-Up
An unofficial web app for iPhone: Norwich City and Wrexham results, a live text feed during matches, fixtures, league table, player stats, news and official highlights. Scores stay hidden until opened.

To put it online with GitHub Pages: push this folder to the `main` branch of a repository, choose **Settings > Pages > Source: GitHub Actions**, then run the "Update and publish" workflow. It is scheduled hourly for highlights and saved copies, but GitHub often runs it hours late, so the app reads results, live matches and new player stats straight from ESPN.

Try it locally: `node scripts/update.mjs && python3 -m http.server -d site`. Tests: `node --test test/logic.test.mjs`.

Scores come from ESPN's unofficial feeds, which may change. News headlines come from the BBC's football feeds and ESPN, and link to the original stories. Not affiliated with Norwich City FC or Wrexham AFC.
