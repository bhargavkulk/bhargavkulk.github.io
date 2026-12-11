const gradients = [
    [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
    [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
    [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
]
const characters = '  .:-='
const skew = 1 / 3
const unskew = 1 / 6
const zoomX = 4.1
const zoomY = 2.4
const animationSpeed = 0.0001

function gradientAt(x, y, z) {
    let hash = Math.imul(x, 0x1b873593) ^ Math.imul(y, 0x85ebca6b) ^ Math.imul(z, 0xc2b2ae35)
    hash ^= hash >>> 16
    return gradients[(hash >>> 0) % gradients.length]
}

function contribution(x, y, z, dx, dy, dz) {
    const radius = 0.6 - dx * dx - dy * dy - dz * dz
    if (radius <= 0) return 0
    const gradient = gradientAt(x, y, z)
    const weight = radius * radius
    return weight * weight * (gradient[0] * dx + gradient[1] * dy + gradient[2] * dz)
}

function noise3D(x, y, z) {
    const offset = (x + y + z) * skew
    const cellX = Math.floor(x + offset)
    const cellY = Math.floor(y + offset)
    const cellZ = Math.floor(z + offset)
    const origin = (cellX + cellY + cellZ) * unskew
    const x0 = x - (cellX - origin)
    const y0 = y - (cellY - origin)
    const z0 = z - (cellZ - origin)

    let step1X = 0, step1Y = 0, step1Z = 0
    let step2X = 0, step2Y = 0, step2Z = 0
    if (x0 >= y0) {
        if (y0 >= z0) {
            step1X = 1
            step2X = 1
            step2Y = 1
        } else if (x0 >= z0) {
            step1X = 1
            step2X = 1
            step2Z = 1
        } else {
            step1Z = 1
            step2X = 1
            step2Z = 1
        }
    } else if (y0 < z0) {
        step1Z = 1
        step2Y = 1
        step2Z = 1
    } else if (x0 < z0) {
        step1Y = 1
        step2Y = 1
        step2Z = 1
    } else {
        step1Y = 1
        step2X = 1
        step2Y = 1
    }

    const x1 = x0 - step1X + unskew
    const y1 = y0 - step1Y + unskew
    const z1 = z0 - step1Z + unskew
    const x2 = x0 - step2X + 2 * unskew
    const y2 = y0 - step2Y + 2 * unskew
    const z2 = z0 - step2Z + 2 * unskew
    const x3 = x0 - 1 + 3 * unskew
    const y3 = y0 - 1 + 3 * unskew
    const z3 = z0 - 1 + 3 * unskew

    return 32 * (
        contribution(cellX, cellY, cellZ, x0, y0, z0) +
        contribution(cellX + step1X, cellY + step1Y, cellZ + step1Z, x1, y1, z1) +
        contribution(cellX + step2X, cellY + step2Y, cellZ + step2Z, x2, y2, z2) +
        contribution(cellX + 1, cellY + 1, cellZ + 1, x3, y3, z3)
    )
}

let viewportWidth = document.documentElement.clientWidth
let viewportHeight = window.innerHeight

function updateViewport() {
    viewportWidth = document.documentElement.clientWidth
    viewportHeight = window.innerHeight
}

window.addEventListener('resize', updateViewport, { passive: true })

function makeProgram(rightGutter) {
    return {
        main({ x, y }, { metrics, time }) {
            const offsetX = rightGutter ? (viewportWidth + 800) / 2 : 0
            // Sample time on a separate axis so the pattern morphs in place.
            const value = noise3D(
                ((offsetX + x * metrics.cellWidth) / viewportWidth) * zoomX,
                ((y * metrics.lineHeight) / viewportHeight) * zoomY,
                time * animationSpeed,
            ) * 0.5
            const index = Math.floor(((value + 1) * 0.5) * characters.length)
            return characters[Math.max(0, Math.min(index, characters.length - 1))]
        },
    }
}

const canvases = [
    document.querySelector('.noise-background-left'),
    document.querySelector('.noise-background-right'),
]
const desktop = window.matchMedia('(min-width: 841px)')
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
const dotColor = getComputedStyle(document.documentElement)
    .getPropertyValue('--dot-color')
    .trim()

let handles = []
let resizeObserver
let generation = 0

function stopBackground() {
    generation++
    for (const handle of handles) handle.stop()
    handles = []
    resizeObserver?.disconnect()
    resizeObserver = undefined
}

async function syncBackground() {
    const currentGeneration = ++generation
    if (!desktop.matches) {
        stopBackground()
        return
    }

    if (handles.length) return

    const { run } = await import('./vendor/play.core/src/run.js')
    if (currentGeneration !== generation || !desktop.matches) return

    const nextHandles = await Promise.all(canvases.map((element, index) => run(
        makeProgram(index === 1),
        {
            element,
            renderer: 'canvas',
            fps: 30,
            pixelRatio: 1.5,
            color: dotColor,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
            fontSize: '16px',
            lineHeight: 1.2,
            autoStart: false,
        },
    )))

    if (currentGeneration !== generation || !desktop.matches) {
        for (const handle of nextHandles) handle.stop()
        return
    }

    handles = nextHandles
    resizeObserver = new ResizeObserver(() => {
        if (motionPreference.matches) {
            for (const handle of handles) handle.step(1, 0)
        }
    })
    for (const canvas of canvases) resizeObserver.observe(canvas)

    for (const handle of handles) {
        handle.step(1, 0)
        if (!motionPreference.matches) handle.start()
    }
}

desktop.addEventListener('change', () => {
    syncBackground().catch(error => console.error('Background animation failed', error))
})

motionPreference.addEventListener('change', ({ matches }) => {
    for (const handle of handles) {
        if (matches) {
            handle.pause()
            handle.step(1, 0)
        } else {
            handle.start()
        }
    }
})

syncBackground().catch(error => console.error('Background animation failed', error))
