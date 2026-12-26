use std::io::{self, Read, Write};
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use yt_dlp::Downloader;
use yt_dlp::client::deps::Libraries;

#[derive(Deserialize)]
struct Request {
    #[serde(rename = "type")]
    kind: String,
    url: String
}

#[derive(Serialize)]
struct Response {
    ok: bool,
    path: Option<String>,
    error : Option<String>
}

fn read_message() -> Option<Vec<u8>> {
    let mut len = [0u8; 4];
    io::stdin().read_exact(&mut len).ok()?;
    let mut buf = vec![0u8; u32::from_ne_bytes(len) as usize];
    io::stdin().read_exact(&mut buf).ok()?;
    Some(buf)
}

fn write_message(resp: &Response) {
    let json = serde_json::to_vec(resp).unwrap();
    let mut out = io::stdout().lock();
    let _ = out.write_all(&(json.len() as u32).to_ne_bytes());
    let _ = out.write_all(&json);
    let _ = out.flush();
}

fn home() -> PathBuf {
    PathBuf::from(std::env::var("HOME").unwrap_or_else(|_| ".".into()))
}

fn log(msg:&str) {
    use std::io::Write;
    if let Ok(mut f) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(home().join("get_media_log")){
            let _ = writeln!(f, "{msg}");
        }
}

fn sanitize(name: &str) -> String {
    name.chars()
        .map(|c| if "/\\:*?\"<>|".contains(c) {'_'} else {c})
        .collect()
}

async fn yt_downloader(url: &str) -> Result<PathBuf, Box<dyn std::error::Error>> {
    log("yt downloader build");
    let base = home().join(".local/share/get_media");
    let libraries = Libraries::new(base.join("libs/yt-dlp"), base.join("libs/ffmpeg"));

    let out_dir = home().join("Downloads/get_media");
    std::fs::create_dir_all(&out_dir)?;

    let downloader = Downloader::builder(libraries, out_dir).build().await?;

    let video = downloader.fetch_video_infos(url).await?;
    let filename = format!("{}.mp4", sanitize(&video.title));
    let path = downloader.download_video(&video, filename).await?;
    Ok(path)
}

fn main(){
    std::panic::set_hook(Box::new(|info| log(&format!("PANIC: {info}"))));
    log("started");

    let rt = tokio::runtime::Runtime::new().unwrap();

    while let Some(raw) = read_message() {
        let resp = match serde_json::from_slice::<Request>(&raw) {
            Ok(req) if req.kind == "download" => match rt.block_on(yt_downloader(&req.url)) {
                Ok(p) => Response { ok: true, path: Some(p.display().to_string()), error: None},
                Err(e) => Response { ok: false, path: None, error: Some(format!("{e:?}")) }
            },
            _ => Response { ok: false, path: None, error: Some("bad request".into()) }
        };

        write_message(&resp);
    }

    log("stdin out");
}