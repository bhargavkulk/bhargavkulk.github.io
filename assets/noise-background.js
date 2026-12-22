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
const frameInterval = 1000 / 30

let noise3D
let currentFrame = 0
let lastFrameTime = 0
let animationFrameId = 0
let generation = 0
let userPaused = false
let width = 0
let height = 0
let cellWidth = 0
let lineHeight = 0
let baselineOffset = 0
let rows = 0
let pageLeft = 0
let pageRight = 0

function simplex(nx, ny, frame) {
    const time = frame * speed * 0.001
    return noise3D(nx * scaleX, ny * scaleY, time) * 0.5
}

function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect()
    width = bounds.width
    height = bounds.height

    const pixelRatio = window.devicePixelRatio || 1
    const backingWidth = Math.round(width * pixelRatio)
    const backingHeight = Math.round(height * pixelRatio)
    if (canvas.width !== backingWidth) canvas.width = backingWidth
    if (canvas.height !== backingHeight) canvas.height = backingHeight

    context.setTransform(backingWidth / width, 0, 0, backingHeight / height, 0, 0)
    context.font = font
    context.textBaseline = 'alphabetic'
    context.fillStyle = getComputedStyle(canvas).color

    const metrics = context.measureText('M')
    cellWidth = metrics.width
    const ascent = metrics.fontBoundingBoxAscent ?? fontSize * 0.8
    const descent = metrics.fontBoundingBoxDescent ?? fontSize * 0.2
    lineHeight = Math.ceil(ascent + descent + 2)
    baselineOffset = (lineHeight - ascent - descent) / 2 + ascent
    rows = Math.ceil(height / lineHeight)

    const pageBounds = page.getBoundingClientRect()
    pageLeft = pageBounds.left - bounds.left
    pageRight = pageBounds.right - bounds.left
}

function drawGutter(frame, edge, gutterWidth, align) {
    const columns = Math.ceil(gutterWidth / cellWidth)
    const start = align === 'right' ? edge - columns * cellWidth : edge
    context.textAlign = align

    for (let row = 0; row < rows; row++) {
        const py = row * lineHeight
        const ny = row / rows
        let text = ''

        for (let column = 0; column < columns; column++) {
            const x = start + (column + 0.5) * cellWidth
            const value = simplex(x / width, ny, frame)
            const level = Math.max(0, Math.min(1, (value + 1) / 2))
            const index = Math.min(characters.length - 1, Math.floor(level * characters.length))
            text += characters[index]
        }

        context.fillText(text, edge, py + baselineOffset)
    }
}

function draw(frame) {
    context.clearRect(0, 0, width, height)
    // Keep partial cells at the viewport edges, away from the article.
    drawGutter(frame, pageLeft, pageLeft, 'right')
    drawGutter(frame, pageRight, width - pageRight, 'left')
}

function updateMotionToggle() {
    const action = userPaused ? 'Resume' : 'Pause'
    motionToggle.hidden = !desktop.matches || motionPreference.matches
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
    if (!desktop.matches || motionPreference.matches || document.hidden || userPaused) return

    if (timestamp - lastFrameTime >= frameInterval) {
        currentFrame++
        draw(currentFrame)
        lastFrameTime = timestamp
    }

    animationFrameId = requestAnimationFrame(animate)
}

async function syncBackground() {
    const currentGeneration = ++generation
    stopAnimation()
    updateMotionToggle()

    if (!desktop.matches) {
        canvas.width = 0
        canvas.height = 0
        return
    }
    if (document.hidden) return

    if (!noise3D) {
        const { createNoise3D } = await import('./vendor/simplex-noise/simplex-noise.js')
        // Canvas text does not redraw when a web font arrives late.
        await document.fonts.load(font).catch(() => {})
        if (currentGeneration !== generation || !desktop.matches || document.hidden) return
        noise3D = createNoise3D()
    }

    if (currentGeneration !== generation || !desktop.matches || document.hidden) return
    resizeCanvas()
    draw(currentFrame)

    if (!motionPreference.matches && !userPaused) {
        lastFrameTime = performance.now()
        animationFrameId = requestAnimationFrame(animate)
    }
}

function resizeBackground() {
    if (!desktop.matches || document.hidden || !noise3D) return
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

handleBackgroundChange()
