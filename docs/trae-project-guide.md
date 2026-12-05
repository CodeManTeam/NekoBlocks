# 用 Trae 创建和运行 Kitten4 项目

本指南从一个空项目开始：在 `work.json` 中配置场景、角色和变量，用 `.kitten.js` 编写脚本，在 Trae 中预览，最后导出 `.bcm4`。这条流程不需要现成的 `.bcm4` 模板。

## 1. 准备工具

1. 安装 Node.js 18 或更新版本。打开 PowerShell，运行：

   ```powershell
   cd 'F:\NewSystem\Desktop\项目\code-to-kitten'
   node --version
   npm install
   ```

2. 在 Trae 扩展面板右上角的 `…` 中选择 **从 VSIX 安装**，选择工具目录里的 `vscode-kitten4/kitten4-editor-0.5.0.vsix`。安装后通过 `Ctrl+Shift+P` 执行 **开发人员：重新加载窗口**。若已经安装本版本，直接重新加载即可。
3. 打开 Trae 设置，搜索 `kitten4.toolkitPath`，填入工具目录的绝对路径：

   ```text
   F:\NewSystem\Desktop\项目\code-to-kitten
   ```

   这里填写的是工具目录，不是下面新建的游戏项目目录。扩展通过它查找编译器及依赖。
4. 启动本机 Kitten4 编辑器服务，并保持窗口运行。当前机器可在 PowerShell 中执行：

   ```powershell
   & 'F:\NewSystem\Desktop\CodemaoSaver\start_kitten4_site.ps1'
   ```

   扩展默认连接 `http://127.0.0.1:8123/kitten4/`。若你的服务地址不同，在 Trae 设置中搜索 `kitten4.editorUrl` 并修改。预览需要此服务；创建项目和导出不需要它。

## 2. 创建项目

在工具目录执行以下命令。目标 `MyKittenProject` 必须尚不存在，父目录必须存在：

```powershell
cd 'F:\NewSystem\Desktop\项目\code-to-kitten'
node src/cli/work-project-cli.js init 'F:\NewSystem\Desktop\项目\MyKittenProject'
```

然后在 Trae 选择 **文件 → 打开文件夹**，打开 `F:\NewSystem\Desktop\项目\MyKittenProject`。生成的文件如下：

```text
MyKittenProject/
  work.json                 项目配置：场景、角色、变量及源码路径
  actors/player.kitten.js   Player 角色脚本
  scenes/main.kitten.js     Main 场景脚本
  assets/                   可放 PNG 图片
  output/                   可放导出的作品
```

`work.json` 是项目配置和脚本之间的关联依据。可以直接修改它，也可以用下面的项目管理按钮修改一部分内容。

## 3. 编辑角色和预览

1. 在文件树打开 `actors/player.kitten.js`，例如改成：

   ```javascript
   onStart(() => {
     repeat(10, () => {
       changeX(10);
       wait(0.1);
     });
   });
   ```

2. 保存脚本以及修改过的 `work.json`（`Ctrl+S`）。在该脚本的编辑器标题栏点击运行图标，或按 `Ctrl+Alt+R`，也可通过 `Ctrl+Shift+P` 执行 **Kitten4: 编译并运行当前源码**。
3. 扩展向上查找引用此文件的 `work.json`，构建其中的全部场景与角色，并打开临时预览。也可打开 `work.json`，点击其标题栏的运行图标，或执行 **Kitten4: 构建并运行 work.json 项目**。

预览不是只运行当前角色；其他配置过的角色脚本也会运行。新项目未配置图片时使用 1×1 白色占位图，可能很难看到；如需明显的角色，请在 `assets/` 中放 PNG 并按下一节设置 `image`。此语言是 Kitten4 JavaScript 子集，不支持任意 JavaScript；可用函数见 [JavaScript API](javascript-api.md)。

## 使用侧边栏管理角色和造型

运行 `work.json` 项目后，Trae 左侧活动栏的 **Kitten4** 图标会打开“舞台与角色”侧边栏。舞台显示项目临时预览；场景下拉框切换当前预览场景，角色列表显示各角色的第一张造型。点击角色会选中它并打开对应脚本文件；选择角色后可点击造型缩略图预览该造型。选择造型只影响临时预览，导出作品的初始造型仍是第一张。

点击 **新建角色**，输入名称后会创建角色脚本并更新 `work.json`。选中角色后点击 **添加 PNG 造型**，扩展会把图片复制到项目 `assets/` 并更新配置；点击造型右上角的 × 可移除配置中的造型。最后一张造型不能移除，移除时图片文件保留，方便其他引用继续使用。侧边栏修改需要先保存当前 `work.json`，修改成功后会保存配置并尝试刷新预览；其他参与构建的源码如有未保存内容，请保存后点击侧边栏的“运行”。

舞台是运行预览，选择列表与场景预览联动；目前尚不支持通过点击舞台上的角色反向选择源码。已有 `.bcm4` 作品也在侧边栏显示运行预览；角色和造型文件管理功能服务于 `work.json` 项目。

## 4. 添加角色和图片

打开 `work.json`。例如，在现有 `Player` 后添加 `Item`：

```json
{
  "version": 1,
  "name": "MyKittenProject",
  "size": { "width": 960, "height": 720 },
  "variables": [{ "name": "score", "value": 0, "visible": true, "theme": "score" }],
  "scenes": [{
    "name": "Main",
    "file": "scenes/main.kitten.js",
    "actors": [
      { "name": "Player", "file": "actors/player.kitten.js", "image": "assets/player.png" },
      { "name": "Item", "file": "actors/item.kitten.js", "x": 100, "y": 0 }
    ]
  }]
}
```

把 `player.png` 放到 `assets/`，并手动新建 `actors/item.kitten.js`，例如：

```javascript
onStart(() => {
  changeX(20);
});
```

配置中的 `file` 和 `image` 路径相对于 `work.json`。只在配置中添加角色不会自动创建脚本文件；文件必须存在。图片必须是支持的 PNG。保存所有文件后重新运行。

## 5. 管理变量和顺序

打开 `work.json`，点击标题栏的管理图标，或执行 **Kitten4: 管理 work.json 项目**：

- **管理变量和列表**：选择全局、某个场景或某个角色，再新建、修改名称或初始值、删除，也可设置初始显示位置、偏移、状态、缩放和样式。初始值使用 JSON，例如 `0`、`"你好"`、`true`、`[1,2]`。列表需要填写 ID，源码引用列表时使用它。
- **调整场景顺序**：选择场景，再选择新位置。
- **调整角色顺序**：先选场景，再选择角色和新位置。

操作会修改编辑器里的 `work.json`，可以撤销；请保存后再运行或导出。界面目前不提供新增场景、角色或管理图片的操作，请直接编辑 `work.json`。这些变量和列表的显示设置属于作品的初始属性，会写入 `work.json` 和导出作品，不会生成运行时积木。也可以直接编辑 `position`、`offset`、`visible`、`scale` 和 `theme`，字段说明见 [work.json 参考](work-json.md)。

扩展还有 **Kitten4: 管理屏幕、角色和造型** 命令，它操作的是打开的 `.bcm4` 作品，不会把修改写回 `work.json`。使用源码项目时，以 `work.json` 为项目配置来源。

### 字符串变量和列表

源码顶层的 `let` 目前只支持有限数字作为初始值。需要字符串、布尔值或列表时，先在 `work.json` 的 `variables` 中配置，或者通过“管理 work.json 项目”新建，然后在源码里直接使用变量名，不要再写一条非数字的 `let`：

```json
"variables": [
  { "name": "guess", "value": "" },
  { "id": "letters", "name": "letters", "type": "list", "value": [] }
]
```

```javascript
onStart(() => {
  guess = "HELLO";
  appendList("letters", "H");
});
```

名称必须在当前可访问的变量中唯一；列表操作使用列表 ID。更多约束见 [JavaScript API](javascript-api.md) 和 [work.json 参考](work-json.md)。MIDI 文件也可在 `work.json` 的 `midis` 中声明，参见 [MIDI 素材](work-json.md#midi-素材)。

## 6. 导出作品

保存配置和源码，打开 `work.json`，点击标题栏的导出图标，或执行 **Kitten4: 导出 work.json 项目**。选择 `.bcm4` 文件，例如项目中的 `output/work.bcm4`。如果文件已存在，扩展会询问是否覆盖；取消则保留原文件。

也可以在工具目录通过 CLI 导出：

```powershell
cd 'F:\NewSystem\Desktop\项目\code-to-kitten'
node src/cli/work-project-cli.js build 'F:\NewSystem\Desktop\项目\MyKittenProject\work.json' 'F:\NewSystem\Desktop\项目\MyKittenProject\output\work.bcm4'
```

重复生成开发作品时，也可在上面的 `build` 命令后加 `--overwrite`；默认仍不覆盖，编译失败会保留原输出。

用 Kitten4 编辑器的 **文件 → 打开电脑文件** 打开导出的作品。新建作品及内嵌图片在目标编辑器和播放器中的兼容性仍在验证，请检查实际显示和运行。

## 常见问题

- **提示找不到工具目录**：检查 `kitten4.toolkitPath` 指向包含 `src` 和 `package.json` 的 Code to Kitten 工具目录，并在该目录运行 `npm install`。
- **提示请先保存项目文件**：保存 `work.json` 和所有参与构建的源码后重试。
- **提示先打开作品**：确认当前脚本的 `file` 已写入其上级项目的 `work.json`，并且配置已保存；否则运行命令会按已有 `.bcm4` 工作流处理。
- **无法连接编辑器**：启动 Kitten4 服务，检查 `kitten4.editorUrl` 与服务地址。
- **不想覆盖已有作品**：在覆盖确认中取消，并选择新文件名。
- **想修改项目以外的已有作品**：请看 [VS Code / Trae 扩展说明](../vscode-kitten4/README.md)；直接应用源码会替换所选角色或场景的整个积木工作区。
