(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })

    const items = await chrome.runtime.sendMessage({ type: 'list', tabId: tab.id })

    const list = document.getElementById('list')
    if (!items.length) return
    list.textContent = ''
    for (const item of items){
        const row = document.createElement('div')
        row.style.cssText = 'padding-bottom: 4px; border-bottom: 1px solid #ddd'
        row.textContent = `[${item.kind}] ${item.filename}`
        const btn = document.createElement('button')
        btn.textContent = item.downloadable ? "Download" : "cant mb"
        btn.disabled = !item.downloadable
        btn.style.marginLeft = '8px'
        if (item.kind === "youtube"){
            // ## ytform / option
            const formatForm = document.createElement('form')
            formatForm.classList.add("ytform" , "width-full")

            // ## choices
            const choices = document.createElement("div")
            choices.innerHTML = `
                <input type="radio" name="ytdl-format" value="video" checked>
                <label for="audio">MP4</label>
                <input type="radio" name="ytdl-format" value="audio">
                <label for="audio">MP3</label>
            `
            formatForm.append(choices)

            // ## buttons
            const submitDiv = document.createElement("div")
            const submitBtn = document.createElement("button")
            submitBtn.type = "submit"
            submitBtn.textContent = "Download"
            submitDiv.appendChild(submitBtn)
            formatForm.appendChild(submitDiv)
            
            // ## first button
            btn.onclick = () => {
                formatForm.style.display = "flex"
                btn.disabled = true
            }

            // ## close format form
            const closeForm = () => {
                formatForm.style.display = "none"
                btn.disabled = false
            }

            // ## cancel button
            const cancelBtn = document.createElement("button") 
            cancelBtn.textContent = " X "
            cancelBtn.type = "button"
            cancelBtn.onclick = closeForm
            submitDiv.appendChild(cancelBtn)

            // ## progress bar
            const status = document.createElement("div")
            const statusText = document.createElement("span")
            const bar = document.createElement("progress")
            bar.max = 100
            bar.style.width = "100%"
            status.append(statusText, bar)
            status.hidden = true

            const render = (state) => {
                const busy = state?.status === "downloading"
                if (busy) closeForm()
                btn.disabled = busy
                btn.textContent = busy ? "Downloadingg...." : "Download"
                submitBtn.disabled = busy
                status.hidden = !state
                bar.hidden = !busy

                if (!state) return

                if (typeof state.progress === "number") bar.value = state.progress
                else bar.removeAttribute("value")

                const format = state.format.toUpperCase()
                if (busy) {
                    const percent = typeof state.progress === "number" ? `${Math.round(state.progress)} %` : ""
                    statusText.textContent = `Downloading ${format}${percent}`
                }else if (state.status === "ok") {
                    statusText.textContent = `${format} downloaded`
                }else {
                    statusText.textContent = `${format} download failed:${state.error}`
                }
            }

            formatForm.addEventListener('submit', (e) =>{
                e.preventDefault()
                
                const format = formatForm.elements['ytdl-format'].value
                
                render({ status: "downloading", format: format === "video" ? "mp4" : "mp3" })
                chrome.runtime.sendMessage({ type: `ytdl-${format}`, url: item.url, tabId: tab.id })
            })

            // ## to restore state
            const key = `dl:${item.url}`
            chrome.storage.onChanged.addListener((changes, area) => {
                if (area === "session" && changes[key]) render(changes[key].newValue)
            })
            const saved = (await chrome.storage.session.get(key))[key]
            if (saved) render(saved)

            btn.disabled = (formatForm.style.display === "flex")
            row.append(btn)
            row.appendChild(formatForm)
            row.append(status)
            list.append(row)
        }else{
            btn.onclick = () => chrome.runtime.sendMessage({ type: 'download', item })
            row.append(btn)
            list.append(row)
        }
    }
})()