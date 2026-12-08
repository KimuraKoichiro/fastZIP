# Security Policy

## Supported Versions

Security fixes are applied on the latest `main` branch (`0.3.x`).

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for suspected security vulnerabilities involving path traversal, symlink/hardlink escape, memory safety, or privilege escalation.

Instead, report vulnerabilities privately through [GitHub Security Advisories](https://github.com/cccccyccccc/fastZIP/security/advisories/new) with:

- A description of the vulnerability and affected component (Rust core, Tauri IPC, CLI, or installer).
- Minimal reproduction steps or a proof-of-concept archive/command.
- Your OS and FastZIP version / commit SHA.

## Security Design Notes

- **Archive Extraction:** Paths are sanitized to prevent directory traversal outside the target output folder.
- **AMSI Integration:** On Windows, optional scanning (`--scan` / UI toggle) submits extracted file buffers through the Windows Antimalware Scan Interface before writing to disk.
- **External RAR Adapter:** RAR extraction is strictly isolated to the external `unrar.exe` / `rar.exe` executable and fails closed when unavailable.
