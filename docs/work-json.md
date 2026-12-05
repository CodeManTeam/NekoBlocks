# work.json 创建作品

`work.json` 把作品、场景、角色与初始数据放在同一份配置中，无需提供已有 `.bcm4`。先从 Code to Kitten 工具目录创建项目，再编译：

```powershell
node src/cli/work-project-cli.js init MyProject
node src/cli/work-project-cli.js build MyProject/work.json MyProject/output/work.bcm4
```

`init` 的目标目录必须不存在，其父目录必须已存在。生成的目录为：

```text
MyProject/
  work.json
  actors/player.kitten.js
  scenes/main.kitten.js
  assets/
  output/
```

编辑 `work.json`、场景及角色源码，再用 `build` 生成新的作品。输出文件必须不存在；重复构建时指定新文件名。初始化若中途失败会报告可能留下的不完整目录，不会覆盖现有项目。你也可以自行创建配置，示例见 `fixtures/stage-demo/work.json`：

在 VS Code 安装并配置 Kitten4 扩展后，打开 `work.json`，标题栏提供运行、导出和项目管理按钮；也可从命令面板运行。打开项目引用的 `.kitten.js` 脚本后，运行按钮会自动找到所属 `work.json` 并预览整个项目。运行和导出前请保存配置和所有引用的源码；预览需要已启动的本机 Kitten4 编辑器服务。导出选择新的 `.bcm4` 文件，已有文件不会被覆盖。项目管理可编辑全局、场景及角色变量，调整场景和角色顺序；修改写入编辑器中的 `work.json`，保存后生效。

```json
{
  "version": 1,
  "name": "我的作品",
  "size": { "width": 960, "height": 720 },
  "variables": [
    { "name": "score", "value": 0, "visible": true, "theme": "score" },
    { "id": "inventory", "name": "背包", "type": "list", "value": ["钥匙"] }
  ],
  "scenes": [{
    "name": "主场景",
    "image": "background.png",
    "actors": [{
      "name": "玩家", "file": "player.js", "image": "player.png",
      "x": -100, "y": 0, "scale": 80,
      "variables": [{ "name": "health", "value": 100 }]
    }]
  }]
}
```

```powershell
node src/cli/work-project-cli.js build work.json output.bcm4
```

`file` 和 `image` 均相对于配置文件所在目录；`image` 接受 PNG 文件。场景也可以设置 `file` 编译场景脚本。省略图片时使用内嵌 1×1 白色占位图。场景和角色 ID 自动分配且每次构建可能不同，不能硬编码到源码。原 `stage-project-cli.js` 仍可使用，配置文件名本身不受限制。

顶层 `variables` 是全局数据，场景和角色的 `variables` 是所属实体的局部数据。变量项支持 `name`、可选 `id`、`type`（`scalar` 默认或 `list`）、`value`、`visible`、`theme`、`scale`、`position`、`offset`。列表源码 API 需要 ID，应为需要引用的列表显式指定 `id`；所有显式 ID 必须在作品中唯一。同一作用域的名称不能重复，跨作用域同名可能导致源码引用歧义。源码中的顶层 `let` 与已配置的同名全局变量初始值必须一致。

场景和角色支持 `x`、`y`、`scale`、`rotation`（弧度）、`rotation_type`、`visible`、`draggable`，角色还支持 `lock`。变量值、显示样式和属性范围沿用 [作品属性管理](project-properties.md) 的校验；不支持未知字段。透明度没有可靠的持久化字段，不接受初始透明度配置。

源码按场景顺序编译，每个场景先编译场景脚本，再依次编译角色脚本。构建失败不会发布输出，输出文件必须不存在。源码应用会替换目标实体的整个积木工作区。

每个源码文件由 Acorn 解析；包含类时先经过受限 OOP 降级，再转为项目的 DSL、Kitten4 原生积木，写入对应场景或角色。OOP 对象属于数据模型，不会自动创建角色或克隆。支持的语法和验证范围见 [JavaScript API](javascript-api.md) 和 [OOP 验证记录](oop-validation.md)。

`fixtures/workflow-example/` 是经过 `init` 后编辑的双角色项目：Player 使用类和引用别名写入 `score`，Item 写入 `otherResult`。对应的 CLI 构建与积木连接已做自动结构检查；这不等同于播放器运行结果。

图片嵌入为 data URL；此前插件播放器存在加载失败的反馈，新建作品和自定义图片的编辑器显示、运行、保存、重开均尚未验证。自动测试仅覆盖结构、编译及图片格式校验；需要分享作品时，应先验证目标播放器及素材可用性。
