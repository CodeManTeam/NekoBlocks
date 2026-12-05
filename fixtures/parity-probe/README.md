# 8086 奇偶标志探针

在官方编辑器运行后，预期 `Done = 1`、`Cases = 1024`、`Errors = 0`。探针对 1024 个 16 位数比较现有逐位计数和 `evenParity8(word % 256)`，覆盖所有低字节和不同高字节；若出现错误，`FirstWord` 为第一组失败输入。

构建：`node src/cli/work-project-cli.js build fixtures/parity-probe/work.json output/parity-probe.bcm4`。输出必须不存在。探针仅验证结果，不衡量性能；自动化测试不会执行官方播放器中的积木。
