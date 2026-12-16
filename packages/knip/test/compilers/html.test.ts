import assert from 'node:assert/strict';
import test from 'node:test';
import compiler from '../../src/compilers/html.ts';

const compile = (html: string) => compiler(html, 'index.html');

test('Module scripts, classic scripts and stylesheet links become imports', () => {
  const html = `<!doctype html>
<html>
  <head>
    <link rel="icon" href="/favicon.svg" />
    <link rel="stylesheet" href="./src/styles/app.scss" />
    <link href="/global.css?v=1#top">
    <script src="/analytics.js"></script>
    <script src="./classic.js"></script>
  </head>
  <body>
    <script type="module" src="/src/main.ts?v=1"></script>
    <script type="module" src="src/other.ts"></script>
    <script type="module">
      import { setup } from './src/setup.ts';
      setup();
    </script>
  </body>
</html>`;

  assert.equal(
    compile(html),
    `import "./src/styles/app.scss";
import "/global.css";
new URL("/analytics.js", import.meta.url);
new URL("./classic.js", import.meta.url);
export * from "/src/main.ts";
export * from "./src/other.ts";

      import { setup } from './src/setup.ts';
      setup();
    `
  );
});

test('Tags are read in any attribute syntax', () => {
  const html = `<link
  rel="stylesheet"
  href="./multi-line.css"
/>
<link rel='stylesheet' href='./single-quoted.css'>
<LINK REL="stylesheet" HREF="./uppercase.css">
<link rel=stylesheet href=./unquoted.css>
<link rel = "stylesheet" href = "./spaced.css">
<link title="a>b" href="./after-angle-bracket.css">
<link data-href="./data.css" href="./after-data-href.css">
<link href="./first.css" href="./second.css">
<script type=module src=./unquoted.ts></script>
<script type="module" data-src="lazy" src="./after-data-src.ts"></script>`;

  assert.equal(
    compile(html),
    `import "./multi-line.css";
import "./single-quoted.css";
import "./uppercase.css";
import "./unquoted.css";
import "./spaced.css";
import "./after-angle-bracket.css";
import "./after-data-href.css";
import "./first.css";
export * from "./unquoted.ts";
export * from "./after-data-src.ts"`
  );
});

test('Comments and text content are not markup', () => {
  const html = `<!-- <link href="./commented-out.css"> -->
<!--[if IE]><link href="./conditional.css"><![endif]-->
<!--><link href="./after-empty-comment.css"><!-- -->
<title><link href="./title.css"></title>
<style>/* <link href="./style.css"> */</style>
<textarea><script type="module" src="./textarea.ts"></script></textarea>
<script>document.write('<link href="./classic-string.css">')</script>
<script type="module">document.write('<link href="./module-string.css">')</script>
<script type="module" src="./with-body.ts">import './body.ts'</script>
<template><link href="./template.css"></template>
<noscript><link href="./noscript.css"></noscript>`;

  assert.equal(
    compile(html),
    `import "./after-empty-comment.css";
document.write('<link href="./module-string.css">');
export * from "./with-body.ts";
import "./template.css";
import "./noscript.css"`
  );
});

test('Attribute values are decoded like Vite does', () => {
  const html = `<link href="./decimal&#45;reference.css">
<link href="./hex&#x2d;reference.css">
<link href="./query.css?a=1&amp;b=2">
<link href="./percent%20encoded.css">
<link href="./malformed.css?value=%E0%A4%A">
<link href=" ./padded.css ">
<script type="module" src="./percent%20encoded.ts"></script>
<script type="module" src="./quote'd.ts"></script>`;

  assert.equal(
    compile(html),
    `import "./decimal-reference.css";
import "./hex-reference.css";
import "./query.css";
import "./percent encoded.css";
export * from "./percent%20encoded.ts";
export * from "./quote'd.ts"`
  );
});

test('Tags that Vite leaves alone are skipped', () => {
  const html = `<link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet">
<link href="//cdn.example.org/reset.css" rel="stylesheet">
<link href="data:text/css,body{}" rel="stylesheet">
<link href="#styles.css" rel="stylesheet">
<link href="./ignored.css" rel="stylesheet" vite-ignore>
<link rel="stylesheet">
<script type="module" src="https://cdn.example.org/module.js"></script>
<script type="module" src="./ignored.ts" vite-ignore></script>
<script src="./ignored.js" vite-ignore></script>
<script type="importmap">{ "imports": { "app": "./app.ts" } }</script>`;

  assert.equal(compile(html), '');
});

test('Classic scripts are optional entries', () => {
  // Bun and Parcel bundle them. Vite leaves them in the page, where they may exist at runtime only.
  const html = `<script src="classic.js"></script>
<script type="text/javascript" src="../shared/classic.ts"></script>
<script type="Module" src="./uppercase-type.ts"></script>
<script nomodule src="/legacy.js"></script>
<script src="https://cdn.example.org/classic.js"></script>`;

  assert.equal(
    compile(html),
    `new URL("./classic.js", import.meta.url);
new URL("../shared/classic.ts", import.meta.url);
new URL("./uppercase-type.ts", import.meta.url);
new URL("/legacy.js", import.meta.url)`
  );
});
