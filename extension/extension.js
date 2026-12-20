const report = (el) => {
    const src = el.currentSrc
    if(!src) return
    const blob = src.startsWith('blob:')
    chrome.runtime.sendMessage({
        type: 'media',
        item: {
            url: src,
            kind: blob ? 'blob' : (el.tagName === 'AUDIO' ? 'audio' : 'video'),
            source: 'element',
            filename: blob ? 'stream (MSE)' : (src.split(/[?#]/)[0].split('/').pop() || 'video.mp4'),
            downloadable: !blob,
        },
    })
}

document.querySelectorAll('video,audio').forEach(report)

document.addEventListener('play', (e) => {
    if(e.target instanceof HTMLMediaElement) report(e.target)
}, true)

new MutationObserver(() => {
    document.querySelectorAll('video,audio').forEach(report)
}).observe(document.documentElement, {childList: true, subtree: true})