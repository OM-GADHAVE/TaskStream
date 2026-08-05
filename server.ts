import express from 'express';
import { createServer as createViteServer } from 'vite';
import { initializeApp, getApp, getApps } from 'firebase-admin/app';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';
import cron from 'node-cron';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import dotenv from 'dotenv';
// Firebase Client SDK for server-side cron (bypasses cross-project IAM issues via API Key)
import { initializeApp as initializeClientApp } from 'firebase/app';
import { 
  getFirestore as getClientFirestore, 
  collection, 
  query, 
  where, 
  getDocs, 
  doc, 
  getDoc, 
  updateDoc, 
  arrayUnion,
  addDoc,
  serverTimestamp as clientServerTimestamp,
  Timestamp as ClientTimestamp
} from 'firebase/firestore';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Initialize Firebase Admin
  let firebaseAdminApp;
  const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
  
  if (!fs.existsSync(configPath)) {
    console.error('firebase-applet-config.json not found. Database features will be unavailable.');
    return;
  }

  const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

  console.log('[Firebase] Config Project ID:', firebaseConfig.projectId);
  console.log('[Firebase] Env Project ID:', process.env.GOOGLE_CLOUD_PROJECT || 'not set');
  console.log('[Firebase] Database ID:', firebaseConfig.firestoreDatabaseId);

  try {
    if (!getApps().length) {
      // In Cloud Run, initializeApp() with no arguments uses Application Default Credentials
      firebaseAdminApp = initializeApp();
    } else {
      firebaseAdminApp = getApp();
    }
  } catch (error) {
    console.error('Failed to initialize Firebase Admin:', error);
  }
  
  // Get Firestore instance using the custom database ID from config
  const db = firebaseAdminApp ? getFirestore(firebaseConfig.firestoreDatabaseId) : null;

  // Initialize Firebase Client (for cross-project access via API Key)
  const clientApp = initializeClientApp(firebaseConfig);
  const clientDb = getClientFirestore(clientApp, firebaseConfig.firestoreDatabaseId);

  // Email setup helper
  const getTransporter = () => {
    if (!process.env.SMTP_HOST) {
      return null;
    }
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_PORT === '465',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  };

  // Cron job: Runs every 15 minutes to check for upcoming deadlines
  if (clientDb) {
    cron.schedule('*/15 * * * *', async () => {
      console.log('[Cron] Checking for upcoming task deadlines...');
      const now = new Date();
      
      try {
        console.log('[Cron] Fetching pending tasks using Client SDK...');
        const q = query(
          collection(clientDb, 'tasks'),
          where('status', '==', 'pending')
        );
        
        const tasksSnapshot = await getDocs(q);
        console.log(`[Cron] Found ${tasksSnapshot.size} pending tasks.`);

        for (const taskDoc of tasksSnapshot.docs) {
          const task = taskDoc.data();
          const taskId = taskDoc.id;
          const creatorId = task.creatorId;

          if (!creatorId) continue;

          // Get user profile
          let userProfile;
          try {
            const userSnap = await getDoc(doc(clientDb, 'users', creatorId));
            userProfile = userSnap.data();
          } catch (userErr) {
            console.error(`[Cron] Failed to fetch user profile for ${creatorId}:`, userErr);
            continue;
          }

          if (!userProfile || !userProfile.email) continue;
          
          // Check if reminders are enabled (default to true if not set)
          const deadlineRemindersEnabled = userProfile.notificationPrefs?.deadlineReminders !== false;
          if (!deadlineRemindersEnabled) continue;

          let taskDeadline;
          if (task.deadline && typeof task.deadline.toDate === 'function') {
            taskDeadline = task.deadline.toDate();
          } else if (task.deadline && task.deadline.seconds) {
            taskDeadline = new Date(task.deadline.seconds * 1000);
          } else {
            continue;
          }

          // Check multiple thresholds
          const thresholds = [48, 24]; // hours before deadline
          const sentReminders = task.emailRemindersSent || [];

          for (const threshold of thresholds) {
            const bufferMs = threshold * 60 * 60 * 1000;
            const thresholdTime = new Date(now.getTime() + bufferMs);

            // If task is due within this threshold BUT not already passed
            if (taskDeadline > now && taskDeadline <= thresholdTime) {
              if (sentReminders.includes(threshold)) continue;

              const transporter = getTransporter();
              if (transporter) {
                try {
                  const daysString = threshold === 48 ? '2 days' : '1 day';
                  await transporter.sendMail({
                    from: process.env.SMTP_FROM || '"TaskStream" <noreply@taskstream.com>',
                    to: userProfile.email,
                    subject: `Urgent: Deadline for "${task.title}" is in ${daysString}`,
                    text: `Hi ${userProfile.name || 'there'},\n\nYour task "${task.title}" is due in less than ${daysString} (${taskDeadline.toLocaleString()}).\n\nDon't let it slip away!\n\nBest,\nTaskStream Team`,
                    html: `
                      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #1e293b; border-radius: 16px; background-color: #0f172a; color: white;">
                        <h2 style="color: #60a5fa; margin-top: 0;">Task Reminder</h2>
                        <p style="color: #94a3b8; font-size: 16px;">Hi ${userProfile.name || 'there'},</p>
                        <p style="font-size: 18px; line-height: 1.5;">This is a reminder that your task "<strong>${task.title}</strong>" is due in less than <strong>${daysString}</strong>.</p>
                        
                        <div style="background: rgba(255,255,255,0.05); padding: 20px; border-radius: 12px; margin: 24px 0; border: 1px solid rgba(255,255,255,0.1);">
                          <p style="margin: 0; color: #60a5fa;"><strong>Deadline:</strong> ${taskDeadline.toLocaleString()}</p>
                          ${task.description ? `<p style="margin: 12px 0 0 0; color: #94a3b8; font-size: 14px;"><strong>Description:</strong> ${task.description}</p>` : ''}
                        </div>

                        <div style="text-align: center; margin-top: 32px;">
                          <p style="color: #64748b; font-size: 12px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.1em;">Sent via TaskStream AI</p>
                        </div>
                      </div>
                    `,
                  });

                  // Mark this specific threshold as sent
                  await updateDoc(doc(clientDb, 'tasks', taskId), {
                    emailRemindersSent: arrayUnion(threshold)
                  });

                  // Log to task_history using Admin SDK to bypass rules
                  if (db) {
                    await db.collection('task_history').add({
                      taskId: taskId,
                      taskTitle: task.title || 'Untitled Task',
                      action: 'reminder_sent',
                      timestamp: FieldValue.serverTimestamp(),
                      userId: creatorId,
                      priority: task.priority || 'medium',
                      type: task.type || 'personal'
                    });
                  }

                  console.log(`[Cron] ${threshold}h Reminder email sent to ${userProfile.email} for task: ${task.title}`);
                  
                  // Break threshold loop for this task to avoid sending multiple emails in one run 
                  // (though thresholds are distinct, a 48h task is also a <72h task, etc)
                  break; 
                } catch (err) {
                  console.error(`[Cron] Failed to send email for task ${taskId}:`, err);
                }
              }
            }
          }
        }
      } catch (err) {
        console.error('[Cron] Error in deadline check job:', err);
      }
    });
    console.log('[Cron] Deadline reminder job scheduled');
  }

  // API Routes
  app.get('/api/health', async (req, res) => {
    let dbStatus = 'disconnected';
    if (clientDb) {
      try {
        const q = query(collection(clientDb, 'tasks'), where('status', '==', 'pending'));
        await getDocs(q);
        dbStatus = 'connected';
      } catch (err) {
        dbStatus = 'error';
      }
    }

    res.json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      notificationsEnabled: !!process.env.SMTP_HOST,
      database: dbStatus
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production: Serve static files from 'dist'
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Critical failure starting server:', err);
});
