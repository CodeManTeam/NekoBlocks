# 字节与 16 位组合位运算探针

本探针使用两个字节的 `bitAnd8`、`bitOr8`、`bitXor8` 分别组合出无符号 16 位结果，并用独立逐位计算对照 256 组输入。在官方编辑器运行后预期 `Done = 1`、`Cases = 256`、`Errors = 0`。如果出现错误，`FirstA`、`FirstB` 和 `FirstOperation` 分别指出第一组失败的输入以及运算：1 为 AND、2 为 OR、3 为 XOR（同一组同时失败时记录最后一项）。

此探针不测试运行时非法输入或完整 8086 标志位，也不衡量性能；输入限制在 0 至 65535 的整数。自动化测试可穷举查找表的全部字节对，但不能代替官方播放器对原生数学与列表积木的行为验证。

构建：`node src/cli/work-project-cli.js build fixtures/bitwise-word-probe/work.json output/bitwise-word-probe.bcm4`。目标文件必须不存在。
