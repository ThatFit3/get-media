(async () => {
    const mod = await import(chrome.runtime.getURL('pkg/get_media.js'))
    await mod.default
    mod.start_watching(item => chrome.runtime.sendMessage({ type: 'media', item }))
})()