# JavaScript 子集 API

移动设备和手柄积木见 [移动设备和手柄 API](mobile-api.md)。
翻译和语音识别积木见 [语言 API](language-api.md)。
WeeeMake 硬件积木见 [WeeeMake API](weeemake-api.md)。
作品初始属性和数据修改见 [作品属性管理](project-properties.md)。
没有现成作品时，可以通过 [work.json 创建作品](work-json.md) 并编译场景和角色源码。

通过 `node src/cli/javascript-source-cli.js --bcm4 <模板.bcm4> <actors|scenes> <实体ID> <源码.js> <新作品.bcm4>` 生成作品。将 `--bcm4` 改为 `--json` 可先检查中间 JSON DSL。输出文件必须不存在。

多个实体可用 `node src/cli/javascript-project-cli.js <模板.bcm4> <项目.json> <新作品.bcm4>` 连续编译。项目文件格式参见 `fixtures/snake-demo/project.json`，其中 `file` 相对项目文件所在目录。按清单顺序编译，新增全局变量须先声明才能在后面的实体引用；同名共享全局变量须匹配初始值。编译在内存完成，任何实体失败均不写输出；通过同目录临时文件和硬链接发布，不覆盖已有输出，目标文件系统须支持硬链接。每个列出的实体仍会替换其整个工作区，未列实体保留。

多实体编译命令可显式加 `--upload-images`，在编译成功后上传内嵌造型图片；登录会话由标准输入提供，默认编译仍完全离线。该选项的凭据处理、限制和未实测的线上行为见 [可选 CDN 图片上传](cdn-upload.md)。

源码是选中实体的完整工作区：回写会替换该实体的所有脚本和函数。其他实体保留。它是编译为 Kitten 积木的受限语法，不执行 JavaScript，也不是通用 JavaScript 编译器。

## 实验性数据类

实现审计、内部数据风险和分层验证记录见 [OOP 验证记录](oop-validation.md)。

可以使用顶层命名类表示纯数据对象。每个字段降级为隐藏全局列表，对象引用是列表索引；同类引用赋值保留别名关系。字段先按声明顺序初始化，再执行构造函数：

```js
class Counter {
  value = 0;
  add(n) { this.value += n; }
  getValue() { return this.value; }
}
let result = 0;
onStart(() => {
  let first = new Counter();
  let alias = first;
  let second = new Counter();
  first.add(3);
  alias.add(2);
  second.add(10);
  result = first.getValue(); // 5
});
```

当前要求恰好一个使用 OOP 的 `onStart`，事件体支持带花括号的数值条件分支及 `repeat(n, () => { ... })` / `repeatTimes`，分支和循环内不能声明或创建对象，最多静态创建 256 个实例；同一源码可包含普通 `onClick`、`onMessage` 等事件，但其他事件不能访问 `onStart` 内的对象引用；字段可以显式声明并使用数值表达式初始值，也可在构造器开头以无条件 `this.字段 = 数值表达式` 创建；创建的字段必须在其他构造器语句之前逐一初始化，初始化时只能读取已初始化字段。普通方法和构造函数支持对 `this` 字段的直接赋值、作为独立语句的前置或后置 `++` / `--`、下文列出的动作、`repeat` / `repeatTimes`、`repeatUntil`、`waitUntil`、`forever` 以及带花括号的 `if/else if/else`；条件支持数值 `<`、`<=`、`>`、`>=`、`equals(...)`、`notEquals(...)` 及其 `&&` / `||` 组合，可嵌套，也支持对这些条件使用一元逻辑非 `!`（例如 `!(this.value < limit)`、`!equals(this.value, limit)` 或 `!((a > 0 && a < limit) || a >= 10)`）。`!` 只接受比较、`equals`/`notEquals` 和逻辑组合，不接受 `!1`、字符串或其他 JavaScript truthiness；编译器按德摩根规则展开逻辑组合，并对比较结果生成 Kitten 逻辑非积木。事件中也支持对实例字段使用独立的 `++` / `--`。这些操作只适用于数值字段，更新表达式的返回值不能使用。返回值方法的方法体只能有一条 `return`，返回表达式支持数字、参数、标量、`this` 字段及支持的算术运算，不能含调用或副作用。无参数方法可用于事件的数值表达式；带参数的方法仅可作为标量直接赋值的完整右侧，例如 `result = counter.sum(other.value, 2)`。实参不允许调用或副作用，并从左到右各求值一次、存入共享临时变量。方法编译时内联，不使用原生函数返回值。启动事件和方法的顶层可声明带初始化值的数值局部变量。不支持循环创建、继承、动态属性、在其他事件中使用 OOP 对象、递归、对象作为参数、初始化时读取自身或后续字段、方法作为值及异步方法。对象不对应角色或克隆，也不会回收；每次开始时清空内部列表。不要修改或从其他脚本访问生成的内部数据。

顶层标量在事件中支持 `=`、`+=`、`-=`、`*=` 和 `/=`，右侧可以使用受限返回方法；后三种复合赋值降级为读取、运算和写回。

普通脚本中的可访问数值标量也支持 `-=`、`*=`、`/=` 和 `%=`，生成读取变量、运算并写回的积木。它们依赖目标变量和右侧值的数值语义，不支持给函数参数赋值。

OOP 的 `onStart` 顶层还可声明带数值初值的 `let` / `const` 局部变量，用于对象构造、方法参数及算术；支持对可变局部变量赋值、复合赋值和独立 `++` / `--`。这些变量在生成作品时使用隐藏的全局存储，因此不提供事件重入隔离；分支和循环中暂不能声明局部变量，`const` 不能重新赋值。普通脚本和 OOP 启动事件也支持对数值标量使用独立的 `++` / `--`，但不支持在表达式中读取其结果。

构造器和无返回值方法的顶层也支持上述数值局部变量，允许在分支和 `repeat` 中读取或修改已声明的 `let`。每个静态调用位置拥有独立生成存储，但同一调用位置仍不具备并发或递归隔离。局部声明必须带初值，不能在声明前读取，不能与参数同名；不能给方法参数赋值。通过构造器创建的字段必须在局部变量声明等其他语句之前初始化。

此子集使用共享全局临时变量，必须确保目标实体的脚本不会重入，尤其不要克隆目标角色或从其他实体触发其重复执行。编译器不能证明整个作品不存在重入。Kitten 播放器的调度及保存重开行为尚未完成实测，数值转换也不保证与 JavaScript 完全一致。类被降级为普通积木，不能保证从积木反向还原原始类。

OOP 的构造器、普通方法及启动事件可以调用以下 Kitten 动作，数值参数可使用受支持的字段和算术表达式：`changeX`、`changeY`、`moveTo`、`moveSteps`、`goForward`、`rotate`、`turn`、`pointTowards`、`setScale`、`setPenSize`、`penUp`、`penDown`、`clearDrawing`、`appear`、`disappear`；角色中还可使用 `nextCostume` 和 `previousCostume`。调用不支持嵌套或有副作用的实参，暂不支持在 OOP 方法内调用不在此表中的 API。若类、参数或对象引用遮蔽动作名，会给出源码位置错误，避免误编译。

OOP 控制 API `repeat`、`repeatTimes`、`repeatUntil`、`waitUntil` 和 `forever` 的名称不能被该作用域内的参数或局部声明遮蔽，包括声明之前的调用；发生冲突时编译器会报错。

## 变量和表达式

`let 名称 = 数字` 声明全局变量；模板已有同名全局变量时初始值必须一致。已有变量可直接按唯一名称引用，也可用 `getVar(id)`、`setVar(id, value)`、`changeVar(id, amount)`；ID 必须属于可访问的标量变量。`showVar(id)`、`hideVar(id)` 控制其显示。局部变量仅支持引用模板已有项。

源码中的顶层 `let` 目前只接受有限数字初值。字符串、布尔值、`null` 和列表应先在 `work.json` 的 `variables` 中配置，再从源码引用，见 [完整示例](trae-project-guide.md#字符串变量和列表)。不支持在源码中把普通 JavaScript 数组或对象直接当作 Kitten 列表使用。

数字、字符串、`+ - * / ** %`、`< <= > >=` 均映射原生积木；`%` 生成 Kitten 取模积木。`equals(a, b)` 是 Kitten EQ，并非 JavaScript `===`。`modulo(a, b)`、`random(a, b)`、`sin(angle)`、`cos(angle)` 映射对应积木，具体取值语义以编辑器为准。`joinText(a, b, ...)`、`username()` 和 `answer()` 提供文本表达式。`===`、`!==` 和其他未列语法不支持。

数值表达式支持一元负号，例如 `-score` 或 `-(x + 1)`，降级为乘以 `-1`。确定为文本的表达式会被拒绝；变量和列表的运行时数值类型需要使用者保证。负零、非有限数值及目标播放器的类型转换行为尚未验收。

普通脚本和 OOP 数值表达式支持 `Math.abs(value)`、`Math.sqrt(value)`，分别生成原生绝对值和平方根积木。`Math` 被同名声明或可访问项目变量遮蔽时会报错，可选调用也不支持。参数应为数值；负数平方根、非有限值、负零及目标播放器的类型转换尚未完成实测。其他 `Math` 方法暂不支持。

`+` 映射 Kitten `math_arithmetic` 的 ADD，不保证与 JavaScript 的动态类型转换一致。已知文本、`joinText`、`username` 和 `answer` 不能直接参与 `+`；变量、列表或云数据的类型无法静态确定，需要文本拼接时应显式使用 `joinText`。

## 事件与控制

`onStart(() => { ... })`、`onClick(() => { ... })`（仅角色）、`onMessage("消息", () => { ... })`、`onBackdropChange("场景ID", () => { ... })` 和 `onCloneStart(() => { ... })`（仅角色）生成事件。`broadcastAndWait("消息")` 会等待接收方；`switchScreen("场景ID")` 切换场景。消息注册在实体所属场景；场景 ID 必须存在。

支持声明无返回值函数并按参数个数调用、`repeat(n, () => { ... })`（或 `repeatTimes`）、`forever(() => { ... })` 和带花括号的 `if/else if/else`。条件须为比较、`equals`、布尔传感器及其 `&&`/`||` 组合。`keyPressed("87")`、`touchingMouse()`、`mouseDown()`、`mouseClick()` 对应原生传感器。`mouseX()` 和 `mouseY()` 读取舞台鼠标坐标，映射原生 `get_mouse_info`。

条件中的 `&&` / `||` 编译成嵌套 `if`，以保留从左到右短路求值；条件支持 `true` / `false` 布尔字面量，也可以使用一元 `!`，例如 `if (!keyPressed("87")) { ... }`。`!` 只接受比较、传感器或其他明确的布尔表达式，不接受数值或文本真值。复杂条件可能生成多份分支，超出限制时会报错。

本地编辑器代码在进入 `repeat` 时计算次数，正的小数会按循环计数向上取整，非正数不执行。可静态算出 NaN 或无穷大的次数会被拒绝；动态次数需自行保证有限，否则可能无法结束。用户函数仅在各自实体内解析；递归或多个事件同时调用同一函数的参数隔离尚未通过运行验证。

隔离验证样本保存在 `fixtures/function-check/`，生成的 `output/function-check-isolated.bcm4` 用于观察并发调用和递归参数是否隔离。当前编辑器会话创建超时，尚无该样本的运行结果。

`warp(() => { ... })` 对应原生 warp；`stop("0")` 停止所有脚本，`stop("1")` 停止当前脚本，`stop("2")` 停止同角色的其他脚本，`stop("3")` 停止其他角色的脚本。前两种须位于当前语句块末尾，后两种可以继续执行后续语句；范围含义依据本地运行时代码，实际行为尚未逐项测试。`selfAttribute("0" | "1" | "2")` 读取样本中出现的自身属性枚举，确切含义以编辑器为准。

## 动作、绘图和外观

动作：`moveTo(x, y)`、`changeX(n)`、`changeY(n)`、`goForward(n)` / `moveSteps(n)`、`rotate(n)` / `turn(n)`、`pointTowards(n)`、`wait(n)`。

绘图：`penUp()`、`penDown()`、`clearDrawing()`、`setPenSize(n)`、`setPenColor("#RRGGBB")`。外观：`appear()`、`disappear()`、`setScale(n)`、`setCostume("造型ID")`、`nextCostume()`；造型 API 仅支持角色且 ID 须属于该角色。`ask(text)` 发出询问。

`cloneActor("角色ID")` 对应原生 mirror 积木，支持当前角色的 ID、`"__self"` 或同场景其他角色 ID；`onCloneStart` 对应 start_as_a_mirror，其直接嵌套的脚本不能克隆自身。运行效果应在目标编辑器中确认。

## 列表和云数据

列表使用模板中既有 ID；允许全局列表和当前实体所属的局部列表：`listLength(id)`、`listItem(id, index)`、`appendList(id, value)`、`insertList(id, index, value)`、`deleteListItem(id, index)`、`clearList(id)`。读取和删除正数索引按编辑器代码从 1 开始；0、负数和越界尚未实测。`listFirstValue`、`deleteListFirst` 是兼容别名。

现有公共或私有标量云变量可用 `cloudValue(id)`、`setCloud(id, value)`；现有公共云列表可用 `cloudListLength(id)`、`appendCloudList(id, value)`、`deleteCloudList(id, index)`。类型和 ID 会校验，联网、权限及云数据行为尚未验证。

`showCloudList(id)`、`hideCloudList(id)` 控制公共云列表显示；`showRanking(id)`、`hideRanking()` 对应排行榜积木，ID 须为现有私有云变量。`setEffect(effect, value)` 支持原生 `"0"` 至 `"7"` 的特效枚举，`setFillColor("#RRGGBB")` 设置原生填充色；效果含义和云服务运行行为仍需编辑器验证。

## 本机独立示例

`fixtures/javascript-sensor-validation.js` 和 `fixtures/javascript-clone-validation.js` 针对本机 `test_simple.bcm4` 的角色 `85f1720a-30f1-40f9-8b31-c27ce8814ad1`。前者按住 W 应向右移动；后者启动后应出现向右偏移的克隆体。请在编辑器实际检查，样本不改动贪吃蛇原作品。

`fixtures/runtime-check` 是隔离运行核验：先用其 `prepare-template.js` 处理 `test_simple.bcm4`，再将 `check.js` 编译到上述角色。启动后稍等一秒观察「清空后长度」「第一项」「随机结果」「独立脚本」「停止后标记」：预期分别为 0、33、1–3 的整数、99、0。最后两项分别检查另一脚本继续执行与当前脚本在 stop 后不再执行。2026-12-04 在本地编辑器运行 `output/runtime-check-isolated-v3.bcm4`，实测值依次为 **0、33、1、99、0**；这验证该样本的一次执行，随机范围和重复运行边界仍需更多测试。贪吃蛇演示通过重复删除第一项清空列表。

`output/keyboard-check-isolated.bcm4` 是键盘隔离核验。启动并点击舞台后，按住 ↑ 至少一秒：预期「上键状态」为 1，方向 X/Y 从 1/0 锁存为 0/1；按住 W 时「W键状态」预期为 1。松键后对应状态回 0，方向保持，采样次数应持续增长。本地编辑器代码使用 ↑ 键码 38，但焦点和实际输入仍需验证。

`fixtures/snake-demo` 是基于同一模板的两角色原型，准备模板时会在新副本中清空所有原有工作区脚本，再生成方向键移动、列表记录蛇身、画笔绘制、随机食物、边界和自碰撞结束逻辑。可按以下命令生成，输出文件必须不存在：

```powershell
node fixtures/snake-demo/prepare-template.js <test_simple.bcm4> <新模板.bcm4>
node src/cli/javascript-project-cli.js <新模板.bcm4> fixtures/snake-demo/project.json <新作品.bcm4>
```

启动后蛇头从原点向右移动，初始食物位于 `(100, 0)`；吃到后预期「得分演示」增加，并从随机候选开始查找未被蛇身占用的食物位置。每帧只接受一个有效方向；碰边、撞到自身或食物候选区域的 273 格全被占用时，「游戏结束」变为 1，随后发送结束消息并停止当前脚本（该区域小于整个移动区域）。尚无胜利画面。本地编辑器运行时代码对整数端点使用包含两端的随机整数、列表正数索引从 1 开始；完整规则仍需实际运行验证。

2026-12-04，本地编辑器运行 `output/snake-core-demo-v7.bcm4`，从初始 0/0 观察到绿色蛇身、得分 1、游戏结束 1。该次验证覆盖一次吃食和结束路径；方向控制、自碰撞、随机食物位置及重启仍待单独验证。

后续 `output/snake-core-demo-v10.bcm4` 隐藏无关角色、缩小蛇头和食物，并在启动时清除旧画笔、回到原点、等待两秒，将移动间隔设为 0.35 秒；使用更新后的短路条件编译器。这些后续改动尚未实测。

独立交互立方体见 `fixtures/interactive-cube/README.md`；本机编辑器已验证拖拽及松手后继续旋转。

## 人脸识别积木（实验）

`captureFace()` 生成“拍摄或上传图像识别人脸”；`faceAge()`、`faceEmotion()`、`faceShape()` 分别读取年龄、情绪和脸型结果。先执行识别，再读取结果；不要将 `captureFace()` 放进 `warp`。样本为 `fixtures/face-ai-validation.js`，生成作品为 `output/face-ai-validation.bcm4`。2026-12-05 本机编辑器已打开并显示四种积木，编译及反编译已测试；摄像头、图片上传、网络服务与识别结果尚未运行验证。

人脸结果可作为条件判断：

- `faceEmotionIs(value)`：`happy`、`fear`、`angry`、`disgust`、`sad`、`surprise`、`neutral`、`pouty`、`grimace`。
- `faceShapeIs(value)`：`square`、`triangle`、`oval`、`heart`、`round`。
- `faceGenderIs(value)`：`male`、`female`。
- `faceGlassesIs(value)`：`sun`、`common`、`none`。

选项必须是字符串字面量，例如 `if (faceEmotionIs("happy")) { ... }`。验证样本是 `fixtures/face-predicates-validation.js`。2026-12-05 编辑器已显示四种判断积木及其连接；真实人脸识别与各选项结果仍未实测。

## 摄像头积木（实验）

`cameraOn()`、`cameraOff()` 切换摄像头；`cameraOpacity(value)` 设置视频透明度；`cameraMotion(target, action)` 读取动作强度或方向。`target` 为 `"stage"`、`"__self"`（仅角色）或同场景角色 ID，`action` 为 `"motion"` 或 `"direction"`。不要在 `warp` 内调用 `cameraOn()` 或 `cameraOff()`。

`fixtures/camera-validation.js` 编译为 `output/camera-validation.bcm4`；2026-12-05 编辑器已确认开关、透明度和舞台/自身的侦测积木显示及连接。设备、权限和数据值未实测。

运算、文字、侦测、列表和云数据扩展及限制见 [数据积木 API](data-blocks-api.md)；逐类型验证状态见 [数据积木覆盖审计](../research/data-block-coverage.md)。
