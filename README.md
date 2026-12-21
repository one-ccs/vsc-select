# VSC Select

VS Code 插件：用于快速选择 ''、\"\"、()、[]、{} \"\"\"\"\"\" 之间的文本。

## 使用

- 用命令 `VSCS:ExpandSelect ` 或快捷键 `ctrl+shift+a` 扩大选择
- 用命令 `VSCS:ShrinkSelect` 或快捷键 `ctrl+shift+z` 收缩选择
- 用命令 `VSCS:ExpandIncludeSelect` 或快捷键 `ctrl+alt+a` 扩大选择并包含括号
- 开启 `vsc-select.copyToSystemClipboard` 后，在资源管理器里用 `ctrl+c` 或右键“复制”，可以把文件粘贴到资源管理器等其他应用

## 选择规则

- 每对配对的括号、引号、注释算两级：里面的内容、连同符号。扩选时跳到严格包住当前选区的最内一级，缩选时回到内一级
  - `a = [foo(bar(x))]` 里光标在 `x` 后面，连按扩选依次选中 `x`、`(x)`、`bar(x)`、`(bar(x))`、`foo(bar(x))`、`[foo(bar(x))]`
- 字符串里的括号和引号不算外层的边界，字符串里转义字符后面的字符不参与结束判断
- 字符串的内容会再扫一遍：里面有配对的括号、引号时也能逐级选，内容里的落单符号只影响字符串内部；散文字符串里配对的括号（如报错文案里的 `(...)`）也算一级
- 字符串里默认不认注释符号，网址里的 `//` 不会被当成注释；可以用 `vsc-select.commentsInStrings` 打开
- 单字符引号不跨行，遇到换行还没闭合时当作落单的引号；多字符引号可以跨行
- 注释里的括号和引号不算边界：行注释到行尾为止，块注释可以跨行，符号按 `vsc-select.comments` 配置
- 落单的闭合括号、没闭合的括号、落单的引号、没闭合的块注释不产生选区
- 正则字面量里的括号和引号，以及 shell 里 `${#变量}` 这种和注释符号同字符的写法，暂不识别

## 设置

设置界面里按下面的分组排列，组内是字母顺序。选择相关的设置改完立即生效，不用重启 VS Code。

选择符号：

- `vsc-select.brackets`：要匹配的括号，可以含多字符括号，默认 `()`、`[]`、`{}`
- `vsc-select.escapeChar`：字符串内的转义字符，默认 `\`，空字符串表示不处理转义
- `vsc-select.quotes`：要匹配的引号，可以含多字符引号，默认 `"""`、`'''`、`"`、`'`、`` ` ``

注释：

- `vsc-select.comments`：按语言配置注释符号，key 为语言 ID 或 `*`；有该语言的条目时只用该条目，否则用 `*`
  - 默认覆盖常见语言：Python、Shell、PowerShell、Ruby、YAML、R 用 `#`，Lua、SQL 用 `--`，HTML、XML 用 `<!-- -->`，CSS 只有 `/* */`，其余语言用 `//` 和 `/* */`
  - Markdown 和纯文本不识别注释
- `vsc-select.commentsInStrings`：是否在字符串内容里识别注释符号，默认关闭

扫描范围：

- `vsc-select.fullScanLimit`：文件字符数不超过该值时每次扫描整个文件，默认 1000000
- `vsc-select.scanWindowChars`：文件超过 `fullScanLimit` 时只扫描选区前后各多少个字符，默认 200000

系统剪贴板：

- `vsc-select.copyToSystemClipboard`：复制文件时同时写入系统剪贴板，默认关闭
  - 仅支持 Windows，只对复制生效，剪切不受影响
  - 关闭后立即恢复 VS Code 原生的复制行为，无需重启
  - 通过覆盖 VS Code 内置的复制命令实现，在 1.151.0 上验证过
- `vsc-select.pasteFromSystemClipboard`：资源管理器里复制的文件也可以在 VS Code 里右键“粘贴”，默认关闭
  - 仅支持 Windows
  - VS Code 窗口获得焦点时检查系统剪贴板，里面有文件而缺少 VS Code 的文件格式时补上，原生的右键“粘贴”随之可用
  - 会往系统剪贴板里多写入一种格式，开启 Windows 剪贴板历史时可能多记一条

## 按需添加的写法

默认值只含最常见的括号和引号。下面这些都验证过能配对，按自己常写的语言加进设置：

- `vsc-select.brackets`
  - `{{` `}}`：模板占位，如 `{{name}}`
  - `<%` `%>`：模板里的输出块，如 `<%= user.name %>`
  - `<?` `?>`：PHP 标签
- `vsc-select.quotes`
  - ``` ``` ```：Markdown 代码块，可以跨行，里面的代码也能逐级选

默认值没覆盖的语言，往 `vsc-select.comments` 里按语言 ID 加条目；条目会整个替代 `*`，要保留 `//` 和 `/* */` 需自己写上：

```json
"vsc-select.brackets": [["(", ")"], ["[", "]"], ["{", "}"], ["{{", "}}"], ["<%", "%>"]],
"vsc-select.comments": { "toml": { "lineComments": ["#"] } }
```

不建议加 `[[` `]]`：`[[1, 2], [3]]` 这样以嵌套数组开头的写法会被当成一对 `[[ ]]`，外层数组选不出来。

## 依赖

- koffi：写入 Windows 剪贴板的原生库，仅在启用上面两个系统剪贴板设置时加载

## 鸣谢

- [Bracket Select](https://github.com/wangchunsen/vscode-bracket-select)：早期灵感来源于 Bracket Select，后续进行了匹配逻辑重构和功能扩展。
