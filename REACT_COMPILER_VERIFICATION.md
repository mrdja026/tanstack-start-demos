# React Compiler Verification Guide

## Quick Verification Steps

### 1. Build Verification
```bash
npm run build
```
**Expected**: Build completes successfully without errors or warnings related to React Compiler.

### 2. Development Server
```bash
npm run dev
```
**Expected**: 
- Server starts without errors
- Check browser console for any React Compiler warnings
- Navigate to `/financial-simulator` route

### 3. Runtime Verification

#### Manual Heatmap Test
1. Navigate to `/financial-simulator`
2. Verify heatmap loads and displays correctly
3. Verify live updates continue to work (cells should mutate over time)
4. Verify controls (pause/resume/reset) work correctly
5. Verify row/cell clicks update the document panel
6. Verify hover interactions work

#### Performance Check
1. Open React DevTools
2. Enable "Highlight updates" in DevTools settings
3. Observe component rerenders during heatmap updates
4. Look for "Memo ✨" indicators on optimized components
5. Compare render frequency - should see fewer unnecessary rerenders

### 4. Unit Tests
```bash
npm test
```
**Expected**: All existing tests pass, including:
- `financial-simulator-store.test.ts`
- `financial-simulator-tick.test.ts`
- Any other related tests

### 5. Compiler Diagnostics

#### Check for Compiler Warnings
- Open browser console
- Look for any React Compiler diagnostic messages
- Common warnings to watch for:
  - "Rules of React" violations
  - Impure render logic
  - Unstable dependencies

#### DevTools Profiler
1. Open React DevTools Profiler
2. Record a session while interacting with the heatmap
3. Review component render times
4. Verify optimized components show reduced render times

## Success Criteria

✅ **Build succeeds** - No compilation errors  
✅ **No runtime errors** - Application functions correctly  
✅ **Heatmap updates work** - Live mutations continue  
✅ **Tests pass** - All unit tests succeed  
✅ **Compiler optimizes** - DevTools shows "Memo ✨" indicators  
✅ **Performance improved** - Fewer unnecessary rerenders observed  

## Troubleshooting

### SSR Stream Errors During Hot Reload

**Symptom**: `ERR_INVALID_STATE: Controller is already closed` errors in console during dev server startup/hot reload.

**Cause**: Known issue with TanStack Router SSR stream handling during hot reloads. Not related to React Compiler.

**Resolution**: 
- These errors are typically harmless and don't affect functionality
- The app should work correctly in the browser despite these warnings
- If the app doesn't load, check browser console for actual runtime errors
- This is a TanStack Router issue, not a React Compiler issue

### Build Fails
- Check `vite.config.ts` for correct plugin configuration
- Verify `babel-plugin-react-compiler` is installed
- Check for syntax errors in components with directives

### Runtime Errors
- Check browser console for specific error messages
- Verify all effects have proper cleanup
- Check for impure render logic

### Compiler Not Optimizing
- Verify `'use memo'` directives are present
- Check that `compilationMode: 'annotation'` is set
- Ensure directives are at the start of function bodies

### Tests Fail
- Review test output for specific failures
- Check if compiler changed effect timing
- Verify store mutations still work correctly

## Next Steps After Verification

If all checks pass:
1. Document performance improvements
2. Consider expanding to `infer` mode (optimize all components)
3. Add directives to other routes/components
4. Remove unnecessary manual memoization (e.g., `colors` useMemo)

If issues found:
1. Document specific problems
2. Review compiler warnings
3. Address violations before expanding scope
4. Consider reverting to annotation mode or removing directives

