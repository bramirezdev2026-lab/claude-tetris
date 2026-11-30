---
description: Crea un git worktree aislado en .trees/<nombre> y ejecuta ahí el requerimiento
argument-hint: <requerimiento a implementar>
allowed-tools: Bash(git worktree:*), Bash(git branch:*), Bash(git status:*), Bash(git -C:*), Read, Edit, Write, Glob, Grep
---

Requerimiento:

$ARGUMENTS

## Pasos

1. **Nombre**: deriva del requerimiento un nombre corto en kebab-case (2–4 palabras, solo `a-z0-9-`, ej. `add-hold-piece`, `fix-rotation-kick`). Si `.trees/<nombre>` o la rama `<nombre>` ya existen, añade sufijo `-2`, `-3`, etc.

2. **Crear worktree** desde la raíz del repo principal:

   ```bash
   git worktree add .trees/<nombre> -b <nombre>
   ```

   Si `.trees/` no está en `.gitignore`, añádelo.

3. **Trabajar SOLO dentro del worktree**. Ruta base: `<raíz-del-repo>/.trees/<nombre>/`.
   - Toda lectura/edición de archivos usa rutas absolutas dentro de `.trees/<nombre>/`.
   - Todo comando git usa `git -C .trees/<nombre> ...`.
   - NUNCA modificar archivos del árbol principal (fuera de `.trees/<nombre>/`), salvo `.gitignore` en el paso 2.

4. **Implementar** el requerimiento completo en el worktree, siguiendo `CLAUDE.md`.

5. **Commit** en la rama del worktree con mensaje convencional (`feat:`, `fix:`, ...). No hacer push ni merge salvo que el requerimiento lo pida.

6. **Reporte final**: nombre del worktree, rama, archivos cambiados, y cómo probar/mergear:

   ```bash
   cd .trees/<nombre> && python3 -m http.server 8000
   git merge <nombre>                 # desde el repo principal
   git worktree remove .trees/<nombre>
   ```
