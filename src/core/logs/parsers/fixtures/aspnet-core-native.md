# ASP.NET Core native JSON Console fixture

Six lines emitted by Microsoft.Extensions.Logging.Console on ASP.NET Core
10.0.9 (.NET SDK 10.0.301). The application did not start a listener. All requests,
IDs and exceptions are synthetic. The mini-app used a single logger and
`AddJsonConsole` with `IncludeScopes = true`. The first run omitted
`TimestampFormat`; the second used an ISO UTC timestamp with seven digits of
fractional seconds. The fixture contains no application traffic or real URLs.

[Official Microsoft documentation](https://learn.microsoft.com/en-us/dotnet/core/extensions/logging/console-log-formatter).
