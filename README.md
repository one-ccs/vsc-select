# VSC Select

VS Code 插件：用于快速选择 ''、\"\"、()、[]、{} \"\"\"\"\"\" 之间的文本。

灵感来自于 [Bracket Select](https://github.com/wangchunsen/vscode-bracket-select)

## 使用

- 用命令 `VSCS:ExpandSelect ` 或快捷键 `ctrl+shift+a` 扩大选择
- 用命令 `VSCS:ShrinkSelect` 或快捷键 `ctrl+shift+z` 收缩选择
- 用命令 `VSCS:ExpandIncludeSelect` 或快捷键 `ctrl+alt+a` 扩大选择并包含括号
- 开启 `vsc-select.copyFileToSystemClipboard` 后，在资源管理器里用 `ctrl+c` 或右键“复制”，可以把文件粘贴到资源管理器等其他应用

## 依赖

- koffi：写入 Windows 剪贴板的原生库，仅在启用上面两个系统剪贴板设置时加载

## Extension Settings

- `vsc-select.copyFileToSystemClipboard`：复制文件时同时写入系统剪贴板，默认关闭
  - 仅支持 Windows，只对复制生效，剪切不受影响
  - 关闭后立即恢复 VS Code 原生的复制行为，无需重启
  - 通过覆盖 VS Code 内置的复制命令实现，在 1.151.0 上验证过
- `vsc-select.pasteFromSystemClipboard`：资源管理器里复制的文件也可以在 VS Code 里右键“粘贴”，默认关闭
  - 仅支持 Windows
  - VS Code 窗口获得焦点时检查系统剪贴板，里面有文件而缺少 VS Code 的文件格式时补上，原生的右键“粘贴”随之可用
  - 会往系统剪贴板里多写入一种格式，开启 Windows 剪贴板历史时可能多记一条
