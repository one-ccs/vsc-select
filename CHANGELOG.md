# Change Log

## [0.5.1]

- 修复在资源管理器的重命名等输入框里按 `Ctrl+C` 时，复制到的是文件路径而不是选中的文字
- 修复同一个符号既是一种括号的闭合符号、又是另一种括号的开始符号时（如同时配置 `<` `>` 和 `>` `<`），前一种括号无法闭合的问题

## [0.5.0]

- 重写扩选算法：扫描文本算出所有配对的括号和引号，扩选、含括号扩选、缩选在它们组成的层级间逐级移动，修复选错范围的问题
- 缩选不再依赖扩选历史，切换文件后仍然可用
- 选择相关的设置改完立即生效，不用重启 VS Code
- 添加 `vsc-select.escapeChar`、`vsc-select.fullScanLimit`、`vsc-select.scanWindowChars`
- `vsc-select.brackets` 支持多字符括号（如 `<%` `%>`）
- 识别注释：注释里的括号和引号不算边界，注释本身也能扩选；`vsc-select.comments` 按语言配置注释符号，默认覆盖常见语言
- 字符串的内容也参与扫描：里面有配对的括号、引号时可以逐级选（如 Markdown 代码块、SQL 语句里的代码）；从字符串缩选、按含括号扩选时会经过内容里的配对
- 添加 `vsc-select.commentsInStrings`（默认关闭）：在字符串内容里识别注释符号
- 设置界面按选择符号、注释、扫描范围、系统剪贴板分组排列
- `vsc-select.copyFileToSystemClipboard` 改名为 `vsc-select.copyToSystemClipboard`，与 `pasteFromSystemClipboard` 命名统一（0.4.0 没有存量用户，直接改名）
- `Ctrl+C` 复制到系统剪贴板的入口不再登记为命令，只保留快捷键绑定；在“键盘快捷方式”里它显示为命令 id `vsc-select.copy-to-system-clipboard`
- 所有选区都没有可去的级别时才提示“未找到匹配的括号”
- **不兼容**：移除 `vsc-select.multipleQuotes`，多字符引号请写进 `vsc-select.quotes`（默认值改为 `"""`、`'''`、`"`、`'`、`` ` ``）

## [0.4.0]

- 添加复制文件到系统剪贴板的功能（`vsc-select.copyFileToSystemClipboard`，仅支持 Windows）
- 添加在 VS Code 里右键粘贴资源管理器所复制文件的功能（`vsc-select.pasteFromSystemClipboard`，仅支持 Windows）

## [0.3.0]

- 添加自定义设置

## [0.2.3]

- 修复多引号无法正确扩选的问题

## [0.2.2]

- 修复未找到匹配的括号时不显示提示的 bug

## [0.2.1]

- 修复多引号选择不全的 bug
- 修复多引号无法扩选引号的 bug

## [0.2.0]

- 添加收缩选择功能

## [0.1.0]

- 添加扩选时包含括号的功能
- 添加继续扩选的功能

## [0.0.1]

- 初始化项目
- 完成基础选择功能
