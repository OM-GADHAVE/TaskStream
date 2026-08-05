# Security Specification for TaskStream

## Data Invariants
1. **User Ownership**: Users own their profiles and personal tasks.
2. **Group Access**: Members of a group (identified by email) can view the group and its tasks.
3. **Group Management**: Only the creator of a group can modify it or add members.
4. **Task Integrity**: 
   - `creatorId` must match the authenticated user.
   - `createdAt` is immutable.
   - `status` and `priority` must have valid values.
   - Personal tasks are only visible to the creator.
   - Group tasks are visible to all group members.

## The Dirty Dozen (Potential Attack Payloads)
1. Creating a task with someone else's `creatorId`.
2. Reading another user's personal task.
3. Adding oneself to a group one doesn't belong to.
4. Deleting a group as a non-creator.
5. Updating a completed task to change its `creatorId`.
6. Reading a group task without being a member.
7. Injecting massive strings into task `title` or `description`.
8. Creating a group as an unverified user.
9. Modifying `createdAt` on a task.
10. Creating a task for a group the user isn't in.
11. List query for all tasks in the system without filtering by ownership.
12. Creating a user profile for a different UID.
