# Claude 상태 키

Claude Code가 일하는 동안 키의 그림(GIF)을 바꿔 보여 주는 기능이에요. Claude Code의 **훅**이 "일 시작 / 끝"을 파일로 남기고, Kivo Deck 앱이 그 파일을 보고 보드에 알려요.

- Claude Code(터미널, 데스크톱 앱의 Code 탭)만 잡아요. 일반 채팅은 못 잡아요.
- Kivo Deck 앱이 켜져 있어야 하고, 보드 펌웨어는 0.3.7 이상이어야 해요.

## 1. 훅 넣기

[Node.js](https://nodejs.org/)가 필요해요.

1. 이 저장소의 `tools/claude-hook.js`를 `~/.claude/kivo-deck/hook.js`로 복사해요. (Windows는 `C:\Users\<이름>\.claude\kivo-deck\hook.js`)
2. `~/.claude/settings.json`에 아래 `hooks`를 넣어요. 경로는 자기 PC에 맞게 바꿔요.

```json
{
  "hooks": {
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "node \"C:/Users/<이름>/.claude/kivo-deck/hook.js\" busy" }] }],
    "PreToolUse": [{ "matcher": "*", "hooks": [{ "type": "command", "command": "node \"C:/Users/<이름>/.claude/kivo-deck/hook.js\" busy" }] }],
    "Stop": [{ "hooks": [{ "type": "command", "command": "node \"C:/Users/<이름>/.claude/kivo-deck/hook.js\" idle" }] }],
    "SessionEnd": [{ "hooks": [{ "type": "command", "command": "node \"C:/Users/<이름>/.claude/kivo-deck/hook.js\" idle" }] }]
  }
}
```

훅은 새로 시작한 Claude Code 세션부터 적용돼요.

## 2. 키 만들기

1. 키를 고르고 **화면 표시**에 쉬는 중 그림(이미지·GIF)을 넣어요.
2. **Claude 상태 키**를 체크하고 **일하는 중일 때 화면**에 다른 그림을 넣어요.
3. **보드에 적용**을 눌러요.

## 동작 방식

- 훅은 세션마다 `~/.claude/kivo-deck/busy/<세션 ID>` 파일을 만들고(일 시작·도구 실행 때), 답이 끝나면 지워요.
- 앱은 1초마다 그 폴더를 봐요. 30분 안에 바뀐 파일이 하나라도 있으면 "일하는 중"이에요. (Claude가 비정상 종료돼 파일이 남아도 30분 뒤에는 쉬는 중으로 돌아가요.)
- 앱이 보드에 `{"cmd":"status","id":1,"on":1}`을 보내면 보드가 그 키의 그림을 바꿔요. 규격은 [protocol.md](protocol.md).
