<!doctype html>
<html lang="en">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="fediverse:creator" content="@bhargavkk@mastodon.social">
        <title>${title}</title>
        <link rel="me" href="https://mastodon.social/@bhargavkk">
        <link rel="stylesheet" href="/style.css">
        <script type="module" src="/noise-background.js"></script>
        <%block name="head_extra"></%block>
    </head>
    <body>
        <div class="page">
            <a class="skip-link" href="#main-content">Skip to main content</a>
            <div class="page-nav-row">
                <nav>
                    <ul>
                        <li><a href="/"><code>/home</code></a></li>
                        <li><a href="/blog"><code>/blog</code></a></li>
                        <li><a href="/garden"><code>/garden</code></a></li>
                        <li><a href="/research"><code>/research</code></a></li>
                        <li><a href="/cv"><code>/cv</code></a></li>
                    </ul>
                </nav>
                <canvas class="noise-background" aria-hidden="true"></canvas>
                <button class="motion-toggle" type="button" aria-label="Pause background animation" hidden>
                    <span class="motion-toggle-icon" aria-hidden="true">⏸</span>
                    <span class="motion-toggle-label">Pause background</span>
                </button>
            </div>
            <main id="main-content" tabindex="-1">
                <h1>${title}</h1>
                ${self.body()}
            </main>
            <hr>
            <footer>
                <img loading="lazy" width="88" height="31" fetchpriority="low" src="/images/emacs.gif" style="image-rendering: pixelated" alt=""/>
                <img loading="lazy" width="88" height="31" fetchpriority="low" src="/images/sanehtml.gif" style="image-rendering: pixelated" alt=""/>
                <img loading="lazy" width="88" height="31" fetchpriority="low" src="/images/firefox3.gif" style="image-rendering: pixelated" alt=""/>
                <img loading="lazy" width="80" height="15" fetchpriority="low" src="/images/ccby.png" style="image-rendering: pixelated" alt="Creative Commons Attribution (CC BY) license"/>
            </footer>
        </div>
    </body>
</html>
