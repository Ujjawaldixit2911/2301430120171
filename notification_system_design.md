# Stage 1

## Notification System REST API Design

### Overview
The notification platform allows logged-in users to receive, view, update, and manage notifications in real time. It uses REST APIs for request-response actions and WebSocket/SSE for real-time delivery.

### Core Actions Supported
1. **Get All Notifications** (supports pagination, limit, and filtering by type)
2. **Get Unread Notifications** (for badges and quick views)
3. **Create/Publish Notification** (for system triggers and administrative actions)
4. **Mark Notification as Read** (marks a single notification as read)
5. **Mark All Notifications as Read** (bulk updates all notifications for a user)
6. **Delete Notification** (soft delete or hard delete of a notification)
7. **Get Notification Analytics/Summary** (unread counts, read counts)

---

## REST API Contract & Schemas

### Base URL
`/api/v1`

### Common Headers
```http
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
Accept: application/json
```

### Notification Object Schema
```json
{
  "id": "uuid-v4-notification-id",
  "recipientId": "student_1042",
  "title": "Placement Drive: AMD Hiring",
  "message": "Advanced Micro Devices Inc. is hiring for Software Engineers. Apply by tomorrow.",
  "type": "Placement", 
  "priority": "High",
  "isRead": false,
  "createdAt": "2026-06-08T10:00:00Z",
  "updatedAt": "2026-06-08T10:00:00Z"
}
```

---

### Endpoints

#### 1. Fetch Notifications (GET `/api/v1/notifications`)
Retrieves a paginated list of notifications for the logged-in user, filterable by notification type.

*   **Query Parameters:**
    *   `page` (integer, default: `1`): The page number.
    *   `limit` (integer, default: `20`): Number of records per page.
    *   `notification_type` (string, optional: `Event`, `Result`, `Placement`): Filter by category.
    *   `unread_only` (boolean, optional): If `true`, returns only unread notifications.
*   **Response (200 OK):**
    ```json
    {
      "success": true,
      "page": 1,
      "limit": 10,
      "totalRecords": 45,
      "totalPages": 5,
      "notifications": [
        {
          "id": "d146095a-0d86-4a34-9e69-3900a14576bc",
          "type": "Result",
          "message": "Mid-term marks are out.",
          "timestamp": "2026-06-08T12:00:00Z",
          "isRead": false
        }
      ]
    }
    ```

#### 2. Create Notification (POST `/api/v1/notifications`)
Publishes a notification to a specific user or a group of users.

*   **Request Body:**
    ```json
    {
      "recipientId": "student_1042",
      "title": "Tech Fest 2026",
      "message": "Registration for annual tech fest is open.",
      "type": "Event",
      "priority": "Medium"
    }
    ```
*   **Response (201 Created):**
    ```json
    {
      "success": true,
      "message": "Notification created successfully",
      "data": {
        "id": "81589ada-0ad3-4f77-9554-f52fb558e09d",
        "createdAt": "2026-06-08T12:05:00Z"
      }
    }
    ```

#### 3. Mark Notification as Read (PATCH `/api/v1/notifications/{id}/read`)
Marks a single notification as read.

*   **Response (200 OK):**
    ```json
    {
      "success": true,
      "message": "Notification marked as read"
    }
    ```

#### 4. Mark All as Read (PATCH `/api/v1/notifications/read-all`)
Marks all unread notifications of the logged-in student as read.

*   **Response (200 OK):**
    ```json
    {
      "success": true,
      "message": "45 notifications marked as read"
    }
    ```

#### 5. Delete Notification (DELETE `/api/v1/notifications/{id}`)
Removes a notification resource.

*   **Response (200 OK):**
    ```json
    {
      "success": true,
      "message": "Notification deleted successfully"
    }
    ```

---

## Real-Time Notification Mechanism

To deliver notifications instantly to logged-in users, we will use **WebSockets** (using Socket.io or native WebSockets) with a fallback to **Server-Sent Events (SSE)** if the connection is behind restricted proxies.

### WebSocket Connection Flow
1. **Handshake**: The client establishes a connection at `wss://api.example.com/ws/notifications`.
2. **Authentication**: The client passes the JWT token as a query parameter or inside the connection header (`sec-websocket-protocol`).
3. **Session Binding**: The server decodes the token, extracts the `studentID`, and binds the WebSocket connection to a Redis session group.
4. **Instant Push**: When a new notification is generated, the backend publishes to Redis Pub/Sub, which triggers the corresponding WebSocket server node to emit a `notification.new` payload to the specific student connection.

### WebSocket Events Schema

#### Server Emit: `notification.new`
```json
{
  "event": "notification.new",
  "data": {
    "id": "notif_999",
    "type": "Placement",
    "title": "AMD Recruitment Drive",
    "message": "Advanced Micro Devices is hiring!",
    "timestamp": "2026-06-08T12:10:00Z"
  }
}
```

#### Client Emit: `notification.acknowledge`
```json
{
  "event": "notification.acknowledge",
  "notificationId": "notif_999"
}
```

---

# Stage 2

## Persistent Storage & Database Schema Design

### Suggested Database: Relational Database (PostgreSQL)
For a notification system of this type, we suggest **PostgreSQL** for the following reasons:
1. **Strict Data Consistency**: Notifications often drive critical workflows (like placements and exam results). Transactions must be ACID-compliant to prevent double-delivery or missing marks-as-read.
2. **Relational Integrity**: Notifications are inherently linked to users (`students`, `professors`, `HRs`). PostgreSQL enforces foreign keys ensuring we don't have orphan notifications.
3. **Advanced Indexing**: PostgreSQL offers Partial Indexes (e.g. indexing only where `is_read = false`), Composite B-Tree Indexes, and partitioning which are critical for high read performance.
4. **JSONB Support**: Allows semi-structured metadata storage if some notifications require dynamic buttons, payloads, or links.

---

### Database Schema (SQL DDL)

```sql
-- Create Enum for Notification Type
CREATE TYPE notification_category AS ENUM ('Event', 'Result', 'Placement');

-- Create Enum for Notification Priority
CREATE TYPE notification_priority_level AS ENUM ('Low', 'Medium', 'High');

-- Notifications Table
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    notification_type notification_category NOT NULL,
    priority notification_priority_level DEFAULT 'Medium',
    is_read BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- Index for Fetching Unread Notifications of a Student (Optimized for performance)
CREATE INDEX idx_student_unread_notifications 
ON notifications(student_id, is_read, created_at DESC);
```

---

### Scaling Problems as Data Volume Increases

As data volume grows to tens of millions of records:
1. **Slow Query Speeds**: Table scans become bottlenecked as the database indexes grow larger than RAM buffer pools.
2. **Index Bloat**: Excessive updates to `is_read` (turning `false` to `true`) lead to table fragmentations and dead tuples, causing B-tree indexing slowdowns.
3. **Connection Exhaustion**: Millions of clients poll or hold open connections, straining database connection pools.

### Mitigation Strategies
1. **Table Partitioning**: Partition the `notifications` table by range of `created_at` (e.g. monthly partitions). Older partitions can be moved to cheaper storage or archived, keeping the active table size small.
2. **Partial Indexes**: Instead of indexing all notifications, index only the unread ones:
   ```sql
   CREATE INDEX idx_unread_only ON notifications(student_id, created_at) WHERE is_read = false;
   ```
3. **Read Replicas**: Separate writes (INSERT notification) from reads (GET student notifications) using a primary-replica architecture.
4. **Database Archiving**: Periodically move notifications older than 90 days to a cold warehouse (like S3/BigQuery) since users rarely check old notifications.

---

### SQL Queries (Stage 1 REST API equivalents)

#### 1. Fetch all notifications of a student (paginated)
```sql
SELECT * FROM notifications 
WHERE student_id = 1042 
ORDER BY created_at DESC 
LIMIT 20 OFFSET 0;
```

#### 2. Fetch unread notifications of a student
```sql
SELECT * FROM notifications 
WHERE student_id = 1042 AND is_read = FALSE
ORDER BY created_at DESC;
```

#### 3. Mark notification as read
```sql
UPDATE notifications 
SET is_read = TRUE, updated_at = NOW() 
WHERE id = 'd146095a-0d86-4a34-9e69-3900a14576bc' AND student_id = 1042;
```

---

# Stage 3

## Relational Query Tuning & Analysis

### Original Query
```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt ASC;
```

### Is this query accurate? Why is it slow?
1. **Accuracy**: Yes, the query is functionally accurate. It retrieves all columns of unread notifications for a specific student, sorted from oldest to newest.
2. **Why is it slow?**
   *   With **5,000,000 notifications** and **50,000 students**, the table contains a high number of rows.
   *   If there is no proper index, the database executes a **Full Table Scan (Seq Scan)** checking all 5,000,000 rows.
   *   Even if there's a single index on `studentID`, the database must filter by `isRead` and then perform an expensive memory or disk-based **File Sort** to satisfy the `ORDER BY createdAt ASC` clause.

---

### Optimizations & Compound Index
To fix this, we should add a **Composite (Compound) Index** containing all the query criteria fields:
```sql
CREATE INDEX idx_notifications_student_unread_created 
ON notifications(studentID, isRead, createdAt ASC);
```

#### Computation Cost Comparison:
*   **Before Index**: The query cost is $O(N)$ table scan + $O(M \log M)$ sorting overhead (where $N$ is total notifications in DB, and $M$ is notifications for student).
*   **After Index**: The cost becomes $O(\log N)$ B-Tree search + $O(K)$ retrieval (where $K$ is the number of unread notifications for that student). Sorting is completely free ($O(1)$) because the composite index stores the nodes pre-sorted by `createdAt`.

---

### Evaluating the Advice: "Add indexes on every column to be safe"
This advice is **highly ineffective and dangerous** in production for several reasons:
1. **Write Performance Penalty**: Every single `INSERT`, `UPDATE`, and `DELETE` must write to all relevant indexes. With indexes on every column, write latency increases exponentially.
2. **Disk and RAM Space Waste**: Indexes are stored in memory. Indexes on every column will bloat the DB footprint, pushing critical indexes out of the RAM buffer pool (cache), causing disk I/O bottlenecks.
3. **Optimizer Confusion**: Too many indexes can confuse the database query planner, leading it to choose sub-optimal multi-index scans instead of a single perfect composite index.

---

### Query: Find all students who got a Placement notification in the last 7 days
```sql
SELECT DISTINCT studentID 
FROM notifications
WHERE notificationType = 'Placement' 
  AND createdAt >= NOW() - INTERVAL '7 days';
```

---

# Stage 4

## High-Traffic Database Optimization Strategies

When every page load triggers a database read for notifications, the database CPU spikes, locking connections and ruining page performance.

| Strategy | Performance Improvement | Tradeoffs & Drawbacks |
| :--- | :--- | :--- |
| **1. Redis Caching (Recommended)** | **High**: Fetches notification list in $<1\text{ms}$ from memory, completely bypassing DB. | **Cache Invalidation Complexity**: Must invalidate/update cache whenever a new notification arrives or a user reads a notification. |
| **2. Read Replicas** | **Medium-High**: Offloads read queries from the primary transactional database. | **Replication Lag**: Replicas might take a few milliseconds to sync, causing students to briefly see unread alerts after clicking them. |
| **3. WebSocket Push / Local State** | **High**: Client fetches notifications only once on load, then listens to updates via WebSockets. | **Connection Overhead**: Server must maintain 50,000 concurrent stateful TCP connections, requiring gateway proxy tuning. |
| **4. Polling with HTTP Cache Headers** | **Low-Medium**: Uses `ETag` or `Last-Modified` headers to return `304 Not Modified`. | **Server Checking Overhead**: The server still has to run lightweight checks to see if notifications changed. |

### Recommendation
Implement **Redis Caching** for the "unread notifications count" and the "latest 10 notifications" per student. Pair it with **WebSockets** so that database reads are triggered *only* when a notification is clicked (marked read) or when the cache misses.

---

# Stage 5

## Asynchronous Mass Notification Redesign ("Notify All")

### Original Pseudocode Shortcomings
```python
function notify_all(student_ids: array, message: string):
  for student_id in student_ids:
    send_email(student_id, message) # calls Email API
    save_to_db(student_id, message) # DB insert
    push_to_app(student_id, message) # WebSocket push
```
1. **Synchronous Execution Block**: The loop executes line-by-line. If one HTTP call to the Email API takes 100ms, notifying 50,000 students takes **83 minutes** to complete!
2. **Single Point of Failure (SPOF)**: If the Email API fails midway, the function crashes, leaving half the students without notifications, and no track of who got what.
3. **No Retries**: The 200 failed emails are permanently lost.
4. **Database Connection Exhaustion**: Opening and executing 50,000 sequential DB operations locks transaction tables, choking other student APIs.

---

### Redesign: Decoupling Email, DB, and WebSockets

**Should DB inserts and Email sends happen together?**
**No.** Database updates and external network operations (emails, push notifications) must be decoupled. Writing to the DB is quick ($<5\text{ms}$), while calling external APIs is slow and unreliable ($100\text{ms}-2000\text{ms}$). We should save to the DB immediately or via batch updates, and delegate email/push deliveries to **asynchronous job queues** (like RabbitMQ, BullMQ, or Kafka).

```mermaid
graph TD
    HR[HR clicks Notify All] --> API[Backend API Endpoint]
    API --> DB_Batch[Batch Insert 50,000 Notifications in DB]
    API --> Queue[Publish Jobs to Message Queue]
    Queue --> Worker1[Email Worker Pool]
    Queue --> Worker2[Push Worker Pool]
    Worker1 --> EmailAPI[External Email Service]
    Worker2 --> WSServer[WebSocket Gateway Server]
```

---

### Revised Asynchronous Pseudocode (BullMQ / RabbitMQ style)

```python
# API Endpoint Handler
function handle_notify_all_request(student_ids: array, message: string):
    # 1. Bulk DB insert (highly optimized, single transaction)
    batch_save_to_db(student_ids, message)
    
    # 2. Enqueue notification jobs in background queue (takes <100ms)
    for student_id in student_ids:
        notification_queue.push({
            "student_id": student_id,
            "message": message,
            "retry_count": 0
        })
        
    return { "status": "processing", "message": "Mass notifications enqueued successfully." }

# Background Worker Process (runs multi-threaded/concurrently)
function process_notification_job(job):
    student_id = job.student_id
    message = job.message
    
    # Send push notification first (in-app WebSocket)
    try:
        push_to_app(student_id, message)
    except Exception as e:
        log_error("Push failed for " + student_id, e)
        
    # Send email (handles API timeouts and retries)
    try:
        send_email(student_id, message)
    except APIException as e:
        if job.retry_count < 3:
            # Re-queue job with exponential backoff
            notification_queue.push({
                "student_id": student_id,
                "message": message,
                "retry_count": job.retry_count + 1
            }, delay = (2 ** job.retry_count) * 1000)
        else:
            log_failed_job_to_dlq(job, e) # Move to Dead Letter Queue for HR manual intervention

---

# Stage 6

## Priority Inbox Strategy & Code Explanation

### Priority Determination Algorithm
We determine the priority of each notification based on two criteria:
1.  **Category Weight**: `Placement` (Weight 3) > `Result` (Weight 2) > `Event` (Weight 1).
2.  **Recency**: Within the same category, notifications are sorted by their timestamp descending (newest first).

### Sorting Comparator (JavaScript)
```javascript
function compareNotifications(a, b) {
  const weightA = getWeight(a.Type);
  const weightB = getWeight(b.Type);
  if (weightA !== weightB) {
    return weightB - weightA; // Higher weight first
  }
  return new Date(b.Timestamp) - new Date(a.Timestamp); // Newer first
}
```

---

### Efficient Top-N Maintenance (Incoming Streams)
In a production system with continuous incoming notification events:
*   **Naive Approach**: Append new notifications to an array and re-sort the entire array. Cost: $O(N \log N)$ where $N$ is total notifications. This is extremely inefficient and slow as $N$ grows.
*   **Optimized Approach (Min-Heap / Bounded Priority Queue)**:
    1.  Maintain a Min-Heap of size $K = 10$.
    2.  For every new incoming notification:
        *   If the heap has $< 10$ elements, insert it directly.
        *   If the heap has $10$ elements, compare the new notification with the root (minimum priority item in our top-10).
        *   If the new notification has a *higher* priority than the root, pop the root and insert the new notification.
    3.  **Time Complexity**: $O(\log K)$ per insertion (which is $O(\log 10) \approx O(1)$ constant time). Re-sorting the whole list is avoided.

```