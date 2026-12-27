import test from 'node:test';
import assert from 'node:assert/strict';
import { activeNavigationItem, mobileNavigation } from '../components/shell/navigation-contract.ts';

test('student navigation selects the correct destinations for nested routes and aliases', () => {
  for (const [path, href] of [
    ['/subjects/audit/progress', '/progress'], ['/subjects/audit/chapter/1', '/syllabus'],
    ['/resources/practice', '/practice'], ['/analytics/forecast', '/analytics/forecast'], ['/tests/mock', '/practice'],
    ['/resources/example/view', '/resources'], ['/planner/today', '/planner/today'],
  ]) assert.equal(activeNavigationItem('student', path)?.href, href);
});

test('operations navigation stays within its area and retains mobile destinations', () => {
  assert.equal(activeNavigationItem('admin', '/dashboard'), undefined);
  assert.equal(activeNavigationItem('admin', '/admin/users/details')?.href, '/admin/users');
  assert.equal(activeNavigationItem('student', '/admin/users'), undefined);
  assert.equal(mobileNavigation('student').length, 4);
  assert.equal(mobileNavigation('admin').length, 4);
});
