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

实验性字节位运算：`bitAnd8(a, b)`、`bitOr8(a, b)`、`bitXor8(a, b)` 分别计算两个无符号字节的按位与、或、异或。两个实参必须是 0–255 的整数；对明显越界的字面量编译器会报错，变量及其他动态值需要调用者保证范围和类型。它们编译成原生数学和列表积木，并按需在作品中加入一个共享的 65,536 项全局隐藏查找表（`__ctk_bit8_table_v1`）；作品体积和加载开销会上升，已有同名不兼容数据时会拒绝构建。多个实体复用同一张表；不要修改该表。已有作品重新编译时也不会自动清理不再使用的表。仅支持普通脚本，类脚本尚不支持；通用 JavaScript 32 位 `&`、`|`、`^`、`~` 和移位尚未实现。查表不保证更快，编辑器、播放器的结果和性能仍需实测。

`evenParity8(value)` 返回数字 `1`（字节中置位数量为偶数）或 `0`（奇数），可用于 8086 的低字节奇偶标志。参数必须是 `0–255` 的整数；动态值由调用者保证。编译器按需生成 256 项隐藏全局列表 `__ctk_even_parity8_v1`，多个实体共享，遇到同名不兼容数据会拒绝编译；不要修改该列表。语义已对 256 个输入做自动对照，真实编辑器和播放器的加载、运行与性能尚待验证。当前仅支持普通脚本；移除所有调用后不会自动删除旧生成列表。

`bitNot16(value)`、`shiftLeft16(value, count)` 和 `shiftRight16(value, count)` 对无符号 16 位整数取反或逻辑移位，左移丢弃超出 16 位的部分，右移补零。例如 `shiftLeft16(32768, 1)` 为 `0`，`shiftRight16(65535, 1)` 为 `32767`。输入须为 `0–65535` 的整数，移位次数须为 `0–15` 的整数；动态输入和次数由调用者保证。这些不是 JavaScript 的 32 位位运算语义。每个输入表达式只求值一次，生成普通数学积木，目前仅支持普通脚本；编辑器、播放器结果及性能仍待实测。

`bitNot32(value)`、`shiftLeft32(value, count)` 和 `shiftRight32(value, count)` 对无符号 32 位整数取反、截断左移及补零右移，结果为 `0–4294967295`。输入必须是该范围内的整数，移位次数必须为 `0–31` 的整数；动态值由调用者保证，不对移位次数自动取模。每个输入表达式只生成一次，编译成普通数学积木。真实播放器的数值精度、运行效果及性能待验证。

`bitAnd32(a, b)`、`bitOr32(a, b)`、`bitXor32(a, b)` 对无符号 32 位数做与、或、异或，返回 `0–4294967295`，使用四次字节查表。默认只接受范围内的整数字面量或普通函数参数；参数值须由调用者保证。开启 `nativeReturnFunctions` 后，可直接传入动态数值表达式：编译器生成原生返回辅助函数，使每个实参只出现一次。该路径继承原生返回函数的调度、并发和播放器兼容性未验证限制，且依赖查表；关闭 `lookupTables` 时不可使用。列表会增加作品体积，不保证更快。

`bitAnd16(a, b)`、`bitOr16(a, b)`、`bitXor16(a, b)` 对两个无符号 16 位数做位运算，使用同一张字节查表。目前参数只能是 `0–65535` 的整数字面量或普通函数的参数，函数参数的范围由调用者保证。可以在普通函数中写 `result = bitAnd16(a, b)`，再用 `compute(value1, value2)` 传入动态值；函数参数在函数内不可赋值。直接传全局变量、列表读取或随机数等表达式会报错，以避免拆分字节时重复读取变化中的值。编辑器、播放器及并发运行效果和性能尚待验证。

普通脚本支持一类编译期内联数值函数，例如 `function addOffset(a, b) { return (a + 2) * b; }`，可在表达式中使用 `addOffset(x, y)`。函数体必须只有一条 `return`，算术返回表达式只允许数值字面量、参数、负号和 `+ - * / % **`；每个参数必须按声明顺序恰好出现一次。此限制保证展开后不会丢弃、重复或调换实参求值。调用参数应为数值；动态值由调用者保证。编译结果是数学积木，不生成原生函数定义、调用或共享临时变量。局部变量、条件返回、递归、调用其他函数以及通用函数返回值仍不支持；此功能不适用于类脚本。内联后的积木不能还原出原来的函数定义，播放器行为待验证。

也可以定义单参数列表读取函数，例如 `function readByte(address) { return memory[address]; }` 或 `function readNext(address) { return memory[address + 1]; }`，之后在表达式中调用。列表必须是当前实体可访问的唯一名称；地址从零开始，由调用者保证计算后的下标是列表范围内的非负整数。下标允许数值算术，参数必须恰好出现一次。展开结果是一次普通列表读取，不生成共享临时变量；它不提供透明分片或 JavaScript 数组越界语义，列表数据类型由作者保证。此类函数只能直接返回一次列表读取，不能将读取结果与其他运算混合；播放器行为待验证。

`work.json` 可选配置 `"compiler": { "inlineNumericFunctions": false, "lookupTables": false }`，分别禁用内联数值函数和生成查找表的 API；两项默认均为 `true`。关闭查表会拒绝使用 8/16 位查表运算和 `evenParity8`，不影响数学积木实现的移位。此开关不会从已有模板删除此前生成的列表，也不会降低模板本身的体积。新建和导入的项目构建均支持该配置。

实验性原生返回值可通过 `"compiler": { "nativeReturnFunctions": true }` 显式启用，默认关闭。例如：

```js
function max(a, b) {
  if (a > b) { return a; } else { return b; }
}
onStart(() => { result = max(3, 5); });
```

启用后，含 `return` 的普通函数编译成原生函数定义、返回值调用和返回积木；每条控制流路径必须返回值，返回函数必须在表达式中使用。允许生成嵌套调用和递归；回调内的 `return`、缺少返回的路径不支持。局部变量需要下面的单独选项，且有递归限制。静态检查和积木结构已测试，但编辑器显示、保存重开、播放器的返回值、递归、并发及性能均未验证；不要在生产作品中依赖这些尚未验证的语义。当前反编译器尚不能转换这些原生返回积木，保留源代码作为修改入口。

普通函数的实验性局部变量可通过 `"compiler": { "functionLocals": true }` 显式启用，默认关闭；需要原生返回值时还应启用 `nativeReturnFunctions`：

```js
function calculate(a) {
  let total = a + 1;
  const extra = 2;
  if (a > 0) { total += extra; }
  return total;
}
```

局部变量仅允许在函数体顶层用 `let` / `const` 声明，必须初始化，支持在后续语句、分支和循环中读取，`let` 可赋值或更新，`const` 不可重新赋值；声明前读取、重复声明及遮蔽现有变量、参数或 API 会报错。实现使用每个函数及实体各自的隐藏全局变量，调用时重新初始化，而不是独立调用帧。编译器会拒绝涉及含局部变量函数的直接或间接递归；作者必须确保同一个函数不会被多个事件、克隆或嵌套执行并发调用，否则数据可能互相覆盖。重复构建仅复用带有匹配生成标记和结构的变量，保留其当前值；旧版本未标记的变量或不兼容数据会报冲突，不自动覆盖或清理。编辑器是否保留生成标记及播放器的显示、保存和运行行为仍待验证。

实验性分片内存可在 `work.json` 中声明，例如：

```json
"compiler": {
  "byteMemories": [{ "name": "ram", "size": 655360, "shardSize": 32768 }]
}
```

普通脚本通过语句读取和写入：

```js
let result = 0;
function readRam(address) { readMemoryByte("ram", address, result); }
function writeRam(address, value) { writeMemoryByte("ram", address, value); }
onStart(() => { writeRam(32768, 123); readRam(32768); });
```

编译时生成零初始化的普通全局列表，并通过条件积木按零基地址选择分片。`readMemoryByte` 的第三个参数必须是可写标量变量；地址和写入值只能是整数字面量或普通函数参数，动态地址及字节值由调用者分别保证为整数和 0–255 的整数。动态地址小于零或大于等于容量时读取不改变目标变量，写入不执行。分片不对代码作者暴露，但列表仍存在于作品中；不要修改列表长度或直接修改分片数据。读写及函数参数的并发行为、编辑器兼容性和性能均待播放器验证。

`size` 为 1–4194304；`shardSize` 默认 32768，范围 1–100000；每块内存最多 128 片，项目最多 8 块，总容量最多 4194304。这些是工具资源上限，不代表播放器支持该容量；数据会直接增加作品体积和加载成本。地址分派使用平衡条件树，速度仍须在播放器测量。配置需要至少一个代码脚本。首次构建会创建零初始化分片；再次以构建产物作为模板时，仅在生成标记、配置、分片数量、长度和字节值均匹配时复用列表并保留内容。未标记的旧产物、用户数据、部分分片或不兼容配置会报冲突，不覆盖或自动删除。导入模板不会被修改，运行时数据也不会自动写回项目。编辑器是否保留生成标记尚待验证。

开启 `nativeReturnFunctions` 后，可使用表达式 `value = memoryByte("ram", address)` 读取分片内存，内存名称必须是字面量。编译器为每个实体和内存生成一个原生返回辅助函数，地址表达式在调用处只出现一次。地址须为整数，由调用者保证动态地址的类型；小于零或大于等于容量时返回 `0`，与语句形式 `readMemoryByte` 越界时不修改目标的行为不同。辅助函数与实验性原生返回值一样，编辑器和播放器的结果、调度、并发及性能仍待验证；无效动态类型和分片被直接修改后的行为不受支持。

动态范围填充与复制使用调用者提供的标量临时变量：

```js
let cursor = 0;
let byteTemp = 0;
function fillRam(start, count, value) {
  fillMemoryBytes("ram", start, count, value, cursor);
}
function copyRam(destination, source, count) {
  copyMemoryBytes("ram", destination, "ram", source, count, cursor, byteTemp);
}
```

起点、数量及填充值只能是整数字面量或普通函数参数；动态值必须是整数，数量须非负，填充值须为 0–255。范围越界或数量为负时整次操作跳过，不修改数据或临时变量；数量为零时不修改内存，但可修改 `cursor`。复制支持不同分片内存以及同一内存的重叠区域，按 `memmove` 方向逐项复制。两个临时变量须为不同的可写标量，操作期间会被覆盖，结束后不恢复。不要在并发或嵌套操作中共用临时变量，也不要同时修改相关内存；操作不是原子的。生成的循环逐项执行，官方播放器结果和速度待验证。

性能对照项目位于 `fixtures/bitwise-benchmark/work.json`。运行 `node src/cli/work-project-cli.js build fixtures/bitwise-benchmark/work.json <新文件.bcm4>` 构建（输出必须不存在），在目标编辑器打开并开始。等待 `benchmarkDone` 为 1，检查 `baselineSum` 和 `tableSum` 均为 36864，再记录 `baselineSeconds` 和 `tableSeconds`。两种方法各做 4096 次 `173 & 91`，分批运行；基准还包含相同的循环及赋值开销，并且始终先运行逐位版本，需多次测试、注意预热和计时分辨率。不能用它推断其他操作、16 位运算或完整模拟器的性能。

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

普通脚本还可用已有列表的唯一名称进行零基下标读取和写入，例如 `value = gbMemory[address]`、`gbMemory[address] = value`。它们分别映射为原生列表的第 `address + 1` 项读取和替换，不创建 JavaScript 数组。列表名必须在当前实体可访问且唯一；重名时使用按 ID 指定的 `listItem` / `replaceListItem`。下标必须是列表范围内的非负整数，动态下标由作者保证；越界、负数、稀疏数组和非数值下标的 JavaScript 行为不受支持。下标写入仅支持独立的 `=`，暂不支持 `+=`、`++`、`delete` 和 OOP 类源码中的下标。Kitten 编辑器与播放器中的行为仍需验证。

普通脚本可使用固定范围的 `fillBytes(listRef("memory"), start, count, value)` 和 `copyBytes(listRef("dst"), dstStart, listRef("src"), srcStart, count)`。起点为零基整数字面量，`count` 为 1–256 的整数字面量；填充值可以是 0–255 的整数字面量，或普通函数参数（由调用者保证为字节）。范围必须在列表声明的初始长度内。复制同一列表的重叠区域时按 memmove 方向展开，源内容须由作者保证为字节。调用者还须保证运行时列表长度没有缩短；多条生成的列表积木并非原子操作，其他脚本并发修改相关列表会影响结果。这些 API 在编译期展开为逐项替换积木，数量随长度增长，不支持动态范围、透明分片或 OOP 类脚本，也不保证比手写循环快。播放器结果待验证。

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
