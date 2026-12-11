This is the browser runner and its canvas renderer from
[ertdfgcvb/play.core](https://github.com/ertdfgcvb/play.core), copied from commit
`9ebc2dd422efc1a6aeab0fe832ab35ec88b4525d`.

The source is included locally so the site does not load the library from a CDN. See
`LICENSE` for the Apache-2.0 license. The canvas renderer also honors a local
`pixelRatio` setting so the background can cap its canvas resolution on HiDPI screens.
