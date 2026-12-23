// Safari can run this module before the stylesheet has loaded.
if (document.readyState !== 'complete') {
    await new Promise(resolve => window.addEventListener('load', resolve, { once: true }))
}

const canvas = document.querySelector('.noise-background')
const context = canvas.getContext('2d')
const page = document.querySelector('.page')
const motionToggle = document.querySelector('.motion-toggle')
const desktop = window.matchMedia('(min-width: 841px)')
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
const darkMode = window.matchMedia('(prefers-color-scheme: dark)')
const characters = '  .:-='
const fontSize = 12
const font = `${fontSize}px ${getComputedStyle(canvas).fontFamily}`
const speed = 2
const scaleX = 3.45
const scaleY = 2
const frameInterval = 1000 / 20

let sample
let currentFrame = 0
let lastFrameTime = 0
let animationFrameId = 0
let generation = 0
let userPaused = false
let inView = false
let width = 0
let height = 0
let cellWidth = 0
let lineHeight = 0
let baselineOffset = 0
let rows = 0
let pageLeft = 0
let pageRight = 0

async function createField() {
    switch (location.pathname.split('/')[1]) {
        case 'blog': return createWaves()
        case 'garden': return createWorley()
        case 'research': return createVoronoi()
    }
    const { createNoise3D } = await import('./vendor/simplex-noise/simplex-noise.js')
    const noise3D = createNoise3D()
    return (nx, ny, frame) => noise3D(nx * scaleX, ny * scaleY, frame * speed * 0.001) * 0.5
}

// Random Fourier modes with independent directions, wavelengths and drift.
function createWaves() {
    const waves = Array.from({ length: 6 }, (_, i) => ({
        kx: (10 + i * 6) * (Math.random() < 0.5 ? -1 : 1),
        ky: 3 + Math.random() * 12,
        phase: Math.random() * 2 * Math.PI,
        speed: 0.006 + Math.random() * 0.012,
        amplitude: 1.4 / (i + 1),
    }))
    return (x, y, frame) => {
        let phase = 16 * Math.PI * y
        for (const wave of waves) {
            phase += wave.amplitude * Math.sin(wave.kx * x + wave.ky * y + wave.phase + frame * wave.speed)
        }
        return 0.46 * Math.cos(phase) + 0.12 * Math.cos(2 * phase + frame * 0.005) - 0.18
    }
}

function createWorley() {
    // Sweep through 3D Worley noise, keeping only the three nearby layers.
    const cols = 14
    const rows = 8
    const layer = () => Array.from({ length: (cols + 2) * (rows + 2) }, (_, i) => ({
        x: i % (cols + 2) - 1 + Math.random(),
        y: Math.floor(i / (cols + 2)) - 1 + Math.random(),
        z: Math.random(),
    }))
    const layers = [layer(), layer(), layer()]
    let depth = 0
    return (nx, ny, frame) => {
        const z = frame * 0.004
        if (z >= depth + 1) {
            layers.shift()
            layers.push(layer())
            depth++
        }
        const x = Math.max(0, Math.min(nx * cols, cols - 0.001))
        const y = ny * rows
        // Sites farther than 0.56 only produce spaces in the character palette.
        const reach = 0.56
        const x0 = Math.floor(x - reach) + 1
        const x1 = Math.floor(x + reach) + 1
        const y0 = Math.floor(y - reach) + 1
        const y1 = Math.floor(y + reach) + 1
        let nearest = 1
        for (let k = Math.floor(z - reach) - depth + 1; k <= Math.floor(z + reach) - depth + 1; k++) {
            for (let j = y0; j <= y1; j++) {
                const offset = j * (cols + 2)
                for (let i = x0; i <= x1; i++) {
                    const site = layers[k][offset + i]
                    const dz = depth + k - 1 + site.z - z
                    const d = (x - site.x) ** 2 + (y - site.y) ** 2 + dz * dz
                    nearest = Math.min(nearest, d)
                }
            }
        }
        // A narrow band of distances reveals the membranes of the cells.
        return 0.75 - 9 * Math.abs(Math.sqrt(nearest) - 0.43)
    }
}

function createVoronoi() {
    const sites = Array.from({ length: 50 }, (_, i) => ({
        cx: i % 10 + 0.5, cy: Math.floor(i / 10) + 0.5,
        phaseX: Math.random() * 2 * Math.PI, phaseY: Math.random() * 2 * Math.PI,
        speedX: 0.004 + Math.random() * 0.006, speedY: 0.004 + Math.random() * 0.006,
    }))
    const xs = new Float64Array(sites.length)
    const ys = new Float64Array(sites.length)
    const distances = new Float64Array(sites.length)
    const factors = Array.from(sites, () => new Float64Array(sites.length))
    const all = Array.from(sites.keys())
    const tiles = Array.from(sites, () => [])
    let lastFrame = -1
    return (nx, ny, frame) => {
        if (frame !== lastFrame) {
            for (const [i, site] of sites.entries()) {
                xs[i] = site.cx + 0.65 * Math.sin(site.phaseX + frame * site.speedX)
                ys[i] = site.cy + 0.65 * Math.sin(site.phaseY + frame * site.speedY)
                // The distance between two sites is the same for every character.
                for (let j = 0; j < i; j++) {
                    const d = Math.sqrt((xs[i] - xs[j]) ** 2 + (ys[i] - ys[j]) ** 2)
                    factors[i][j] = factors[j][i] = d ? 0.5 / d : Infinity
                }
            }
            for (const [i, tile] of tiles.entries()) {
                const x = i % 10 + 0.5
                const y = Math.floor(i / 10) + 0.5
                let bound = Infinity
                for (let j = 0; j < sites.length; j++) {
                    const dx = Math.abs(xs[j] - x) + 0.5
                    const dy = Math.abs(ys[j] - y) + 0.5
                    bound = Math.min(bound, dx * dx + dy * dy)
                }
                // A bisector within 0.15 can separate distances by at most 0.3.
                const limit = (Math.sqrt(bound) + 0.3) ** 2
                tile.length = 0
                for (let j = 0; j < sites.length; j++) {
                    const dx = Math.max(0, Math.abs(xs[j] - x) - 0.5)
                    const dy = Math.max(0, Math.abs(ys[j] - y) - 0.5)
                    if (dx * dx + dy * dy <= limit) tile.push(j)
                }
            }
            lastFrame = frame
        }
        const x = nx * 10
        const y = ny * 5
        const nearby = x < 0 || x >= 10 ? all : tiles[Math.floor(y) * 10 + Math.floor(x)]
        let nearest
        let first = Infinity
        for (const i of nearby) {
            const d = (x - xs[i]) ** 2 + (y - ys[i]) ** 2
            distances[i] = d
            if (d < first) {
                first = d
                nearest = i
            }
        }
        // Distance to the closest bisector keeps edges thin even as sites meet.
        let edge = 0.15
        const factor = factors[nearest]
        for (const i of nearby) {
            if (i === nearest) continue
            const distance = (distances[i] - first) * factor[i]
            if (distance < edge) edge = distance
        }
        return 0.9 - 12 * edge
    }
}

function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect()
    const pageBounds = page.getBoundingClientRect()

    // Bound both the number of sampled characters and the backing store on large displays.
    const gutterArea = (bounds.width - pageBounds.width) * bounds.height
    const scale = desktop.matches ? Math.sqrt(Math.max(1, gutterArea / 650_000)) : 2 / 3
    const maxRatio = desktop.matches ? Math.sqrt(4_000_000 / (bounds.width * bounds.height)) : 2
    const pixelRatio = Math.min(window.devicePixelRatio || 1, maxRatio)
    const backingWidth = Math.round(bounds.width * pixelRatio)
    const backingHeight = Math.round(bounds.height * pixelRatio)
    if (canvas.width !== backingWidth) canvas.width = backingWidth
    if (canvas.height !== backingHeight) canvas.height = backingHeight

    width = bounds.width / scale
    height = bounds.height / scale
    context.setTransform(backingWidth / width, 0, 0, backingHeight / height, 0, 0)
    context.font = font
    context.textBaseline = 'alphabetic'
    context.fillStyle = getComputedStyle(canvas).color

    const metrics = context.measureText('M')
    cellWidth = metrics.width
    const ascent = metrics.fontBoundingBoxAscent ?? fontSize * 0.8
    const descent = metrics.fontBoundingBoxDescent ?? fontSize * 0.2
    lineHeight = desktop.matches ? Math.ceil(ascent + descent + 2) : height / 8
    baselineOffset = (lineHeight - ascent - descent) / 2 + ascent
    rows = Math.ceil(height / lineHeight)

    pageLeft = (pageBounds.left - bounds.left) / scale
    pageRight = (pageBounds.right - bounds.left) / scale
}

function drawGutter(frame, edge, gutterWidth, align) {
    const columns = Math.ceil(gutterWidth / cellWidth)
    const start = align === 'right' ? edge - columns * cellWidth : edge
    // On phones, crop a strip from a wider field so the cells stay legible.
    const fieldWidth = desktop.matches ? width : Math.max(width, 900)
    const fieldHeight = desktop.matches ? height : fieldWidth / 2
    context.textAlign = align

    for (let row = 0; row < rows; row++) {
        const py = row * lineHeight
        const ny = desktop.matches ? row / rows : (py + (fieldHeight - height) / 2) / fieldHeight
        let text = ''

        for (let column = 0; column < columns; column++) {
            const x = start + (column + 0.5) * cellWidth
            const value = sample(x / fieldWidth, ny, frame)
            const level = Math.max(0, Math.min(1, (value + 1) / 2))
            const index = Math.min(characters.length - 1, Math.floor(level * characters.length))
            text += characters[index]
        }

        context.fillText(text, edge, py + baselineOffset)
    }
}

function draw(frame) {
    context.clearRect(0, 0, width, height)
    if (!desktop.matches) {
        drawGutter(frame, 0, width, 'left')
        return
    }
    // Keep partial cells at the viewport edges, away from the article.
    drawGutter(frame, pageLeft, pageLeft, 'right')
    drawGutter(frame, pageRight, width - pageRight, 'left')
}

function updateMotionToggle() {
    const action = userPaused ? 'Resume' : 'Pause'
    motionToggle.hidden = motionPreference.matches
    motionToggle.querySelector('.motion-toggle-icon').textContent = userPaused ? '▶' : '⏸'
    motionToggle.querySelector('.motion-toggle-label').textContent = `${action} background`
    motionToggle.setAttribute('aria-label', `${action} background animation`)
}

function stopAnimation() {
    if (!animationFrameId) return
    cancelAnimationFrame(animationFrameId)
    animationFrameId = 0
}

function animate(timestamp) {
    animationFrameId = 0
    if (!inView || motionPreference.matches || document.hidden || userPaused) return

    const elapsed = timestamp - lastFrameTime
    const interval = desktop.matches ? frameInterval : 1000 / 10
    if (elapsed >= interval - 1) {
        currentFrame += Math.min(elapsed, 250) / frameInterval
        draw(currentFrame)
        lastFrameTime = timestamp
    }

    animationFrameId = requestAnimationFrame(animate)
}

async function syncBackground() {
    const currentGeneration = ++generation
    stopAnimation()
    updateMotionToggle()

    if (!inView || document.hidden) return

    if (!sample) {
        // Canvas text does not redraw when a web font arrives late.
        await document.fonts.load(font).catch(() => {})
        if (currentGeneration !== generation) return
        const field = await createField()
        if (currentGeneration !== generation) return
        sample = field
    }

    resizeCanvas()
    draw(currentFrame)

    if (!motionPreference.matches && !userPaused) {
        lastFrameTime = performance.now()
        animationFrameId = requestAnimationFrame(animate)
    }
}

function resizeBackground() {
    if (!inView || document.hidden || !sample) return
    resizeCanvas()
    draw(currentFrame)
}

function handleBackgroundChange() {
    syncBackground().catch(error => console.error('Background animation failed', error))
}

window.addEventListener('resize', resizeBackground, { passive: true })
darkMode.addEventListener('change', resizeBackground)
desktop.addEventListener('change', handleBackgroundChange)
motionPreference.addEventListener('change', handleBackgroundChange)
document.addEventListener('visibilitychange', handleBackgroundChange)
motionToggle.addEventListener('click', () => {
    userPaused = !userPaused
    handleBackgroundChange()
})

new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    handleBackgroundChange()
}).observe(canvas)
