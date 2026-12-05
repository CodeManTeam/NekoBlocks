# 运算、文本和侦测扩展（实验）

以下 API 生成 Kitten 原生积木；下列字段选项直接来自本机编辑器定义。源码编译、反编译与非法输入测试通过；各积木的实际运行时数值、设备和联网行为仍需单独验证。

`showLegacyVar('变量ID')`、`hideLegacyVar('变量ID')` 用于保留旧版显示/隐藏变量积木，引用模板中已有且可访问的标量变量。

- `mathUnary(op, value)`：`ROOT`、`ABS`、`NEG`、`LN`、`LOG10`、`EXP`、`POW10`。
- `mathRound(op, value)`：`ROUND`、`ROUNDUP`、`ROUNDDOWN`。
- `numberIs(property, value)`：`EVEN`、`ODD`、`PRIME`、`WHOLE`、`POSITIVE`、`NEGATIVE`；`isDivisible(value, divisor)`。
- `textLength(value)`、`textContains(text, part)`、`calculateText(value)`、`convertType(type, value)`（`number`、`string`、`boolean`）、`splitText(text, separator)`、`selectText(text, start, end)`。索引、类型转换和字符串计算语义以 Kitten 为准。
- `stageInfo('width' | 'height')`、`timerValue()`、`timerControl('start' | 'stop' | 'reset')`、`timerVisibility('show' | 'hide')`。
- `voiceVolume()`、`voiceDetection('open' | 'close')`、`deviceOrientation('X' | 'Y')`、`atBoundary('0' | '1' | '2' | '3' | '4')`、`isRunningDevice('mobile' | 'computer' | 'tablet')`、`userId()`。边界 0/1/2/3/4 分别为全部、左、上、下、右。麦克风、移动设备和云身份需要目标环境支持。
- `listIndexOf(listRef('列表ID'), value)`、`listContains(listRef('列表ID'), value)` 引用模板已有的全局列表或当前实体所属的局部列表，名称相同时以 ID 区分。

样本：`fixtures/data-blocks-validation.js` 和 `fixtures/sensing-validation.js`。

## 列表扩展

基本列表接口接受已有列表的字符串 ID：`listLength(id)`、`listItem(id, index)`、`listLast(id)`、`appendList(id, value)`、`insertList(id, index, value)`、`deleteListItem(id, index)`、`deleteListLast(id)`、`clearList(id)`。可访问全局列表以及当前实体所属的局部列表，无法访问其他实体的局部列表。`listFirstValue(id, index)` 和 `deleteListFirst(id, index)` 是对应按索引访问、删除的兼容名称，不是省略索引的形式。

`replaceListItem(listRef('列表ID'), index, value)`、`copyList(listRef('目标ID'), listRef('来源ID'))`、`showList(listRef('列表ID'))`、`hideList(listRef('列表ID'))`。替换使用从第几项起计的原生 `first` 模式。列表需在模板中已有，局部列表仅可由所属实体引用。隔离作品已验证局部列表添加、包含、显示及首项替换；其他情况仍需验证。

上述方法生成运行时积木；要直接修改作品中已有变量和列表的初始值、显示状态或监视器位置，请使用 [作品属性管理](project-properties.md)。索引语义以 Kitten 为准；本机运行时代码的正数索引从 1 开始，0、负数和越界情况尚未完整实测。

## 云列表扩展

`cloudItem(id, index)`、`cloudIndexOf(id, value)`、`cloudContains(id, value)`、`insertCloudList(id, value, index)`、`replaceCloudItem(id, index, value)`。ID 必须为模板中已有的公共云列表；索引使用原生 `nth` 模式。以上仅完成结构和源码往返验证，云服务、权限、同步和具体索引行为尚未联网实测。

云变量扩展：`changeCloud(id, "increase" | "decrease", value)`、`showCloudVariable(id)`、`hideCloudVariable(id)` 使用已有公共或私有标量云变量 ID；`rankingIs("show" | "hide")` 判断排行榜显示状态。云行为尚未联网验证。

其他支持：`boolValue('TRUE' | 'FALSE')`、`boolNot(condition)`、`textChars(text, start[, end])`；`runningDevice()`、`distanceTo('__mouse' | 角色ID)`、`actorHidden('__self' | 角色ID)`、`screenIs(场景ID, 'true' | 'false')`、`screenIsValue(场景表达式, 'true' | 'false')`。后者可用动态场景名、ID 或 1 起始的场景序号，运行行为尚待编辑器验证。角色须在当前场景。

扩展的核心 API：`tan()`、`asin()`、`acos()`、`atan()`、`**`、`currentTime('year' | 'month' | 'date' | 'week' | 'week_num' | 'hour' | 'minute' | 'second')`、`keyReleased(键码或 'any')`、`mouseUp()`、`listLast(ID)`、`deleteListLast(ID)`。`collides(对象1, 对象2)` 支持当前角色、同场景角色/组、阵营，以及第二个对象的鼠标和边缘；`touchingColor(对象, '#RRGGBB')` 检测碰色。`actorAttribute(对象, '0'–'17')` 读取内置属性枚举，也接受目标角色已有局部标量变量的 UUID；须属于该角色。

`replaceListLast(listRef(ID), value)`、`cloudLastItem(ID)`、`replaceCloudLast(ID, value)` 对应末项模式。以上均完成结构测试；末项索引行为、颜色及云数据仍需实际运行验证。

`deleteCloudLast(ID)` 和 `clearCloudList(ID)` 分别生成删除末项与删除全部的云列表积木。
