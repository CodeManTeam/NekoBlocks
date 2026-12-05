# OOP Counter

数值字段自增、自减和引用别名示例。运行：

```powershell
node src/cli/work-project-cli.js build fixtures/oop-counter/work.json <新输出文件.bcm4>
```

预期启动后 `result` 为 1210，角色 X 坐标增加 11；点击角色时 `result` 增加 1。该示例的编译和结构经过自动检查；Kitten 编辑器打开、保存重开及播放器行为由用户验收。对象只是数据，不会自动生成角色或克隆。OOP 仍受 `docs/oop-validation.md` 中的事件、并发与数值限制约束。
