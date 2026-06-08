/**
 * Priority Inbox System (Stage 6)
 * 
 * To run:
 *   node priority_inbox.js --token YOUR_JWT_TOKEN
 * or set environment variable:
 *   $env:NOTIFICATION_API_TOKEN="YOUR_JWT_TOKEN"
 *   node priority_inbox.js
 */

const http = require('http');
const readline = require('readline');

// Config
const API_URL = 'http://4.224.186.213/evaluation-service/notifications';
const WEIGHTS = {
  'placement': 3,
  'result': 2,
  'event': 1
};

function getWeight(type) {
  if (!type) return 0;
  return WEIGHTS[type.toLowerCase()] || 0;
}

// Compare notifications based on Weight (descending) and Recency (descending)
function compareNotifications(a, b) {
  const weightA = getWeight(a.Type);
  const weightB = getWeight(b.Type);
  
  if (weightA !== weightB) {
    return weightB - weightA; // Higher weight first
  }
  
  // Parse and compare timestamps (newer first)
  const timeA = new Date(a.Timestamp.replace(' ', 'T')).getTime();
  const timeB = new Date(b.Timestamp.replace(' ', 'T')).getTime();
  return timeB - timeA;
}

// Fetch notifications from the API
function fetchNotifications(token) {
  return new Promise((resolve, reject) => {
    const options = {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json'
      }
    };
    
    http.get(API_URL, options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        if (res.statusCode === 200) {
          try {
            const parsed = JSON.parse(data);
            resolve(parsed.notifications || []);
          } catch (e) {
            reject(new Error('Failed to parse JSON response.'));
          }
        } else if (res.statusCode === 401) {
          reject(new Error('401 Unauthorized: The authorization token is invalid.'));
        } else {
          reject(new Error(`API responded with status code: ${res.statusCode}. Body: ${data}`));
        }
      });
    }).on('error', (err) => {
      reject(new Error(`Network error: ${err.message}`));
    });
  });
}

// Keep a bounded sorted list of size K (e.g. 10) to maintain top K efficiently
class PriorityInboxTracker {
  constructor(limit = 10) {
    this.limit = limit;
    this.items = [];
  }

  // Insert a new notification in O(K) time
  insert(notification) {
    // Binary search insert or direct insertion sort for small K
    let insertIdx = 0;
    while (insertIdx < this.items.length && compareNotifications(this.items[insertIdx], notification) < 0) {
      insertIdx++;
    }
    
    // Insert at index
    this.items.splice(insertIdx, 0, notification);
    
    // Bounded limit check
    if (this.items.length > this.limit) {
      this.items.pop(); // Remove the lowest priority element
    }
  }

  // Bulk process a list of notifications
  processAll(notifications) {
    for (const notif of notifications) {
      this.insert(notif);
    }
  }

  getTopNotifications() {
    return this.items;
  }
}

// Prompts user for console input
function promptUser(query) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  return new Promise((resolve) => rl.question(query, (ans) => {
    rl.close();
    resolve(ans.trim());
  }));
}

async function main() {
  console.log("=== Priority Inbox CLI (Stage 6) ===");
  
  // 1. Resolve Token
  let token = process.env.NOTIFICATION_API_TOKEN;
  
  // Check command-line arguments
  const tokenArgIdx = process.argv.indexOf('--token');
  if (tokenArgIdx !== -1 && process.argv[tokenArgIdx + 1]) {
    token = process.argv[tokenArgIdx + 1];
  }
  
  if (!token) {
    console.log("Authorization token not found in env variables or arguments.");
    token = await promptUser("Please enter your Bearer token: ");
  }
  
  if (!token) {
    console.error("Error: Bearer token is required to proceed.");
    process.exit(1);
  }
  
  console.log("Fetching notifications from API...");
  
  try {
    const rawNotifications = await fetchNotifications(token);
    console.log(`Successfully fetched ${rawNotifications.length} notifications.`);
    
    // Process them using the bounded heap/tracker
    const tracker = new PriorityInboxTracker(10);
    tracker.processAll(rawNotifications);
    
    const top10 = tracker.getTopNotifications();
    
    console.log("\n--- Top 10 Priority Notifications ---");
    console.table(top10.map((n, idx) => ({
      '#': idx + 1,
      'Type': n.Type,
      'Message': n.Message,
      'Timestamp': n.Timestamp,
      'Weight': getWeight(n.Type)
    })));
    
  } catch (err) {
    console.error(`\nError: ${err.message}`);
    process.exit(1);
  }
}

// Run script if called directly
if (require.main === module) {
  main();
}
