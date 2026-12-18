# Kivo Deck — Claude Code 작업 안내

DIY 스트림덱(Kivo Lab "Kivo Deck")의 펌웨어와 PC 앱 저장소예요. 사용자는 하드웨어·임베디드 초보자예요.
**사용자에게는 항상 한국어로, 쉬운 말로 설명**하고, 명령어는 Windows(PowerShell) 기준으로 알려 주세요.

## 하드웨어 한눈에 보기 (자세한 건 docs/hardware.md)
- MCU: ESP32-S3-DevKitC-1 **N16R8** (16 MB flash, 8 MB OPI PSRAM), 메인 PCB 아랫면에 직접 납땜
- 화면: MSP4021 4.0" 480×320, ST7796S + XPT2046 저항막 터치, 같은 SPI 버스. 백라이트는 3V3 직결(항상 켜짐), LCD SDO 미연결
- 입력: 투명 아크릴 키 15개(화면 위 5×3, 터치로 인식), EC11 엔코더 2개(누름 포함), 60 mm 페이더 2개(ADC)
- USB: 뒷면 USB-C 단자 보드 → GPIO19/20(네이티브 USB). 펌웨어 업로드도 이 포트
- 핀 배정은 `firmware/src/pins.h`가 기준. **신호 핀은 바꿔도 되지만 전원(3V3/GND/5V)은 PCB에 고정**

## 저장소 구조
```
firmware/   PlatformIO 프로젝트 (Arduino core 3.0.7, LovyanGFX 1.2.7, ArduinoJson 7, AnimatedGIF)
app/        PC 앱 (Tauri 2 + React/TypeScript, Windows · Mac)
.github/    release.yml: v* 태그를 올리면 앱(Win·Mac)·펌웨어를 빌드해 GitHub 릴리스로 배포
docs/       hardware.md(치수·핀), protocol.md(기기↔앱 시리얼 규격), roadmap.md(개발 순서)
hardware/   PCB 거버·3D 출력·아크릴 파일과 그걸 만든 파이썬 스크립트 (이미 주문 완료, 참고용)
```

## 펌웨어
- 빌드: `cd firmware; pio run` / 업로드: `pio run -t upload` / 시리얼: `pio device monitor`
- 이 PC에서 pio는 PATH에 없고 `F:\pio_env\Scripts\pio.exe`(전용 venv). 로그를 파일로 받을 땐 `PYTHONIOENCODING=utf-8`
- platformio.ini는 pioarduino 플랫폼 `51.03.07`(= Arduino core 3.0.7). 빌드 확인됨(RAM 13% · Flash 17%)
- 구조: `main.cpp`(입력 읽기·터치 보정) → `deck.cpp`(번들 설정·페이지·화면·길게/두 번/토글·노브 동작·화면 보호) / `link.cpp`(시리얼 명령·번들 받기) / `hidout.cpp`(키보드·미디어 키). `link`는 POSIX 함수 이름과 겹쳐서 namespace는 `pc`
- 번들은 LittleFS `/b/`에 저장(파티션 이름 `spiffs`, 약 9.9 MB). 큰 버퍼(JSON·JPEG·GIF·수신 줄)는 PSRAM에 둠
- 보드 파일이 `-DARDUINO_USB_MODE=1`을 기본으로 넣어서 `build_unflags`로 빼 두었음. 지우면 TinyUSB가 아니라 HW CDC 모드로 빌드돼 HID 키보드가 안 됨
- USB 모드: TinyUSB(USB-OTG)로 HID 키보드 + Consumer Control + CDC 시리얼을 동시에 씀 (`ARDUINO_USB_MODE=0`, `ARDUINO_USB_CDC_ON_BOOT=1`)
- 처음 업로드나 업로드가 안 될 때: ESP32의 BOOT 버튼을 누른 채 RST를 눌렀다 떼면 다운로드 모드. 업로드 후 COM 포트 번호가 바뀔 수 있음
- 일반 모드(COM8, SER에 콜론 없음)에서는 esptool 자동 전환이 실패함. 대신 PowerShell `SerialPort`로 포트를 열었다 닫으면 보드가 다운로드 모드(COM7, SER에 콜론 있음)로 넘어간 적이 있음(같은 보드에서 2번). 다운로드 모드에서 빠져나오는 건 esptool `hard_reset`(RTS)으로 안 됐고, 다시 업로드하면 RTC WDT 리셋으로 일반 모드로 돌아옴
- 납땜 전에는 DevKit의 "USB" 표시 포트(네이티브 USB)로 테스트할 수 있음. 화면·노브 없이도 시리얼 `{"cmd":"hello"}` 응답으로 확인 가능. 이때 페이더 핀이 떠 있어서 `fader` 이벤트가 마구 찍히는 건 정상
- 페이더는 config.h `FADERS_INSTALLED` 1이 기본. 페이더 없는 보드는 0으로 빌드(떠 있는 핀의 값이 PC 볼륨을 움직임). 지금 보드 두 대는 납땜 방향상 `FADER1_INVERT`·`FADER2_INVERT` 모두 1. 릴리스 펌웨어는 모든 보드가 같은 파일을 받으니 이 값들이 전부에 적용됨
- 부팅 로고: `logo.cpp`가 `logo_jpg.h`(480×320 JPEG)를 밝기 단계로 다시 그려 페이드인(백라이트 조절이 안 되므로). 로고를 바꾸면 `firmware`에서 `python tools/make_logo.py`(Pillow 필요)로 헤더를 다시 만듦
- 상태 키: 키 `status: "claude"`면 PC 상태에 따라 `visual`(쉬는 중)·`onVisual`(일하는 중)을 바꿔 보여 줌. Claude Code 훅(`tools/claude-hook.js`) → `~/.claude/kivo-deck/busy/` 파일 → `system.rs` `claude_status` → `status.ts`가 1초마다 보고 보드에 `status` 명령. 번들에는 두 상태의 GIF가 다 들어감(`bundle.ts`). 사용법은 docs/claude-status.md. 마스코트 GIF는 재배포 허가가 없어 저장소에 넣지 않음
- 누름 효과: 키 그림을 스프라이트에 담아 누른 점에서 퍼지는 고리를 섞어 그림(`deck.cpp` `fxFrame`, 길이 `PRESS_FX_MS`). 앱 "화면 맞춤"에서 끄기·색·테두리 두께
- GIF가 멈춘다는 신고가 오면 `{"cmd":"state"}`의 `gifs`로 보드에서 프레임이 늘고 있는지부터 확인. 보드 재생은 3 MB 전체 화면 GIF로 40초 이상 확인했고, 영상 → GIF 변환(`media.ts` `seekFrame`)은 프레임이 준비될 때까지 기다림
- 화면 맞춤: 고무판이 가리는 여백·키 간격·키별 미세 조정은 앱 설정 `settings.screen`(`model.ts` ScreenLayout, 모든 보드 공통). `render.ts` `keyRect`가 이걸 따르고 번들 `rects`로 보드에도 같은 영역을 보냄
- 터치: 키는 가장 가까운 키 중심으로 판단(기본은 격자 가운데, 앱 "키별 위치 보정"으로 보드마다 저장). 누름/뗌 시간·최소 압력·경계 폭·미끄러짐도 앱 "터치 조절"에서 보드마다 저장. 규격은 docs/protocol.md "터치 조절"
- 터치는 보정 전까지 꺼져 있고, 그동안 화면에는 키 대신 보정 안내가 떠 있음(노브 1을 누르면 보정 시작). 값은 NVS에 있어서 펌웨어를 다시 올려도 유지됨

### 실물로 확인해야 하는 가정 (추측값)
- `DISPLAY_ROTATION`(config.h): 조립 후 화면이 뒤집혀 보이면 0~3 중 조정하고 터치 보정 다시
- 색이 이상하면 display.h의 `invert` / `rgb_order`를 바꿔 볼 것
- 엔코더 방향이 반대면 input 쪽에서 부호만 뒤집기 (PCB 수정 불필요)
- 터치 보정: 두 노브를 누른 채 USB를 꽂거나 `{"cmd":"calibrate"}`. 값은 NVS(Preferences "kivo"/"tcal")에 저장

## PC 앱
- 실행: `cd app; npm run tauri dev` (처음 한 번 `npm install`). Rust는 `%USERPROFILE%\.cargo\bin`, MSVC Build Tools 설치됨
- 브라우저 미리보기: `npm run dev` 후 일반 브라우저로 열면 `src/devmock.ts`가 Rust 명령을 흉내 냄(기기 없이 화면 확인용). 데스크톱 앱과 같은 1420 포트라 동시에 못 띄움
- 세팅 파일: `%APPDATA%\lab.kivo.deck\store.json` + `media\`(이미지·GIF·소리)
- 데이터: OS별 프리셋 3칸(`slots`) → 페이지(폴더 포함) → 키 15 / 노브 2 / 페이더 2. 이 PC OS의 사용 칸이 비면 다른 OS의 프리셋을 빌려 쓰고, 그 OS 전용 기능은 앱과 보드 화면에 "사용 불가"로 그림 (`model.ts` `resolvePreset`)
- 프리셋은 앱에서만 고르고 고침. 보드에는 "보드에 적용"(또는 연결될 때 해시가 다르면 자동)으로 **번들**을 보냄 (`bundle.ts`, `sync.ts`)
- 기능 목록은 `src/catalog.ts` 한 곳: `hid()` = 보드가 직접 실행(앱 없어도 동작), `run()` = 앱이 실행(`src-tauri/src/actions.rs`의 `Op`). 프로그램별 기능은 `APP_PACKS`에 팩을 추가 (Photoshop·OBS·Premiere Pro·Figma·Claude·ChatGPT·DeepSeek 하네스·Steam·Ollama·VS Code·Antigravity·ComfyUI). 팩 도우미: `shortcut`(OS별 키 `{windows, mac}` 가능)·`shortcutDial`·`launch`(이름으로 설치된 앱 열기)·`prompt`(AI 앱에 글 보내기)·`openUrl`·`comfyApi`(ComfyUI 서버 HTTP)
- **확실하지 않은 단축키는 넣지 않는다**(공식 문서 없으면 열기·질문 보내기만). 설치된 앱 찾기는 시작 메뉴 .lnk + `Get-StartApps`(Store 앱은 `shell:AppsFolder\AppID`로 엶)
- 소리 출력/입력 장치 바꾸기는 Windows 전용(`audio_device.rs`, 비공개 IPolicyConfig COM). Mac은 아직 미지원
- 화면 그리기는 `render.ts` 하나로 앱 미리보기와 보드 JPEG/GIF를 똑같이 만듦. 영상 → GIF 변환·GIF 디코드는 `media.ts`(gifenc·gifuct-js)
- Rust: `device.rs`(포트 찾기·번들 전송) `runtime.rs`(act/fader → 실행, 앞 프로그램 감지로 페이지 자동 전환) `actions.rs`(enigo 키 입력·열기) `audio.rs`(Windows Core Audio / Mac osascript) `obs.rs`(obws) `store.rs` `system.rs`(CPU·메모리) `gpu.rs`(GPU별 사용률: Windows PDH "GPU Engine" + DXGI 이름, id = 어댑터 이름. LUID는 부팅마다 바뀌어서 쓰지 않음) `apps.rs`(설치된 앱: 시작 메뉴 .lnk와 대상 exe / Mac .app, 지금 소리 나는 앱)
- 실시간 사용률 키(CPU·메모리·GPU)는 표시 모양 5가지(숫자·원형·반원 게이지·막대·그래프)와 GPU 선택(`gpuId`, 비우면 가장 바쁜 GPU)을 가짐. 앱이 1초마다 타일로 그려 보드에 보냄
- 키 자리 바꾸기: `DeckView.tsx`에서 키를 0.35초 누르고 있으면 이동 모드, 다른 키에서 떼면 두 `KeyCfg`를 맞바꿈(여러 칸 이미지는 그대로)
- 설정 저장: 2026-12-17에 부팅 때 자동 실행된 앱이 설정을 못 읽고 하루 종일 저장도 안 된 적이 있음(원인 미확인, 다시 켜니 정상). 그래서 `state.ts`가 읽기를 5번 시도하고, 저장 실패를 로그에 띄우고, 타이머만 믿지 않고 2초 넘게 밀린 저장은 다음 수정 때 바로 씀
- 창을 닫으면 트레이로 숨음. 로그인 시 자동 실행(`--autostart` 인자, 개발 모드에서는 등록 안 함)
- 업데이트: `tauri-plugin-updater`가 `github.com/jejykim/kivo-deck` 최신 릴리스의 `latest.json`을 확인. 서명 비밀 키는 `%USERPROFILE%\.tauri\kivo-deck.key`(비밀번호 없음, **절대 커밋 금지**), 공개 키는 tauri.conf.json. GitHub 저장소 Secrets `TAURI_SIGNING_PRIVATE_KEY`에 키 파일 내용을 넣어야 릴리스가 서명됨
- 새 버전 내기: `app/package.json`·`app/src-tauri/Cargo.toml`·`app/src-tauri/tauri.conf.json`의 version을 같이 올리고 `git tag vX.Y.Z; git push --tags`. 펌웨어를 고쳤으면 `firmware/src/config.h`의 `FW_VERSION`도 올림(릴리스 파일 이름이 이 값을 따름)
- 펌웨어 업데이트: 설정 → 펌웨어 업데이트(`components/FirmwareUpdate.tsx`, `device.rs`의 `firmware_*`). 최신 릴리스 또는 고른 `.bin`을 시리얼 `ota.*`로 보냄. 규격은 docs/protocol.md. **fw 0.3.0 미만 보드는 USB로 한 번 직접 올려야 함**. `.bin` 경로는 `firmware/.pio/build/kivo-deck/firmware.bin`

## 기본 동작 (번들 없을 때)
- 키 1~12 → F13~F24, 키 13~15 → Ctrl+F13~F15
- 노브 1 → 시스템 볼륨 ±, 누르면 음소거

## 작업 원칙
- 기기↔앱 규격은 docs/protocol.md를 먼저 고치고 양쪽을 맞출 것. 필드 추가는 OK, 기존 필드 의미 변경은 버전 올리기
- 세팅의 원본은 PC 앱(store.json, 프리셋 6칸). 기기는 이 PC OS용으로 만든 번들만 가짐. 플래시 수명 때문에 "적용"할 때·해시가 다를 때만 기록
- 백라이트가 3V3 직결이라 밝기 조절은 불가. 화면 보호는 검은 화면
- 큰 변경 전에는 사용자에게 무엇을 바꾸는지 한두 문장으로 먼저 설명
- 개발 순서와 진행 상황은 docs/roadmap.md에 체크
