# Word shapes

Kept here, outside the app's own code, because they are another thread's built module (the docs list it as an outside part). These files are copied unchanged from https://thenewurbankid-web.github.io/bigger/words/ (repo thenewurbankid-web/bigger,
page/words/, PR 78 and 79). They are made by the word shapes thread. shapes.js is its built module: it imports `effect`, which
the page maps to its own copy. words.json holds the words it asks with. dictionary.json is its dictionary data.
The adapter (engine/adapter4.mjs) loads them. A line goes to the word shapes first, and when they ask (waiting), the chat shows
the question with Yes and No. On a Yes, each line of the chain goes through engine4 like a taught line.
