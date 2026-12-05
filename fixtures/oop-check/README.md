# OOP 播放器检查

使用已有作品和其中一个角色或场景的 ID 构建独立检查作品：

```shell
node fixtures/oop-check/build.js template.bcm4 actors 角色ID oop-check.bcm4
```

脚本会清除输出副本中所有实体的积木，保留原模板文件，并显示三个结果变量。打开输出作品、点击开始后，预期 `firstResult = 5`、`aliasResult = 5`、`secondResult = 10`。保存并重新打开后再次运行，结果应相同。该示例没有验证克隆、并发、其他事件或所有数值运算。生成文件须不存在；模板中不能有与示例结果变量冲突的变量。

这是人工运行检查；生成作品或自动测试通过不代表播放器检查已通过。

构造顺序及无参数返回值的独立样本使用新的输出文件运行：

```shell
node fixtures/oop-check/build.js template.bcm4 actors 角色ID oop-order.bcm4 --order
```

预期依次为 `6、11、12`：先初始化 `x = 2` 和 `y = 5`，然后执行构造器。此样本同样尚未在真实播放器验证。

返回值与多个实例的样本使用 `--returns`，输出须为新路径：

```shell
node fixtures/oop-check/build.js template.bcm4 actors 角色ID oop-returns.bcm4 --returns
```

预期依次为 `7、15、66`，分别覆盖构造后读取、通过别名修改后读取，以及同一表达式中多次读取两个实例。尚未在真实播放器验证。
