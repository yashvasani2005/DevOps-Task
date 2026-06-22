# Todo REST API — DevOps Interview Task

A production-grade **Todo REST API** built with Node.js/Express and PostgreSQL, deployed on **AWS ECS Fargate** with full CI/CD via GitHub Actions and Infrastructure as Code using Terraform.

---

## 🏗️ Architecture Overview

```
Internet → ALB (port 80) → ECS Fargate Tasks → RDS PostgreSQL
                              ↕ (logs)
                         CloudWatch Logs
```

| Component | Technology |
|---|---|
| Runtime | Node.js 20 (Alpine) |
| Framework | Express.js |
| Database | PostgreSQL 16 (AWS RDS) |
| ORM | Sequelize + migrations |
| Auth | JWT (access + refresh tokens) |
| Docs | Swagger UI (`/api-docs`) |
| Container | Docker (multi-stage) |
| Registry | Amazon ECR |
| Compute | AWS ECS Fargate |
| Load Balancer | AWS ALB |
| IaC | Terraform |
| CI/CD | GitHub Actions |
| Monitoring | CloudWatch Logs + Container Insights |

---

## 📋 Prerequisites

| Tool | Version | Install |
|---|---|---|
| Node.js | ≥ 20 | [nodejs.org](https://nodejs.org) |
| Docker | Latest | [docker.com](https://docker.com) |
| AWS CLI | v2 | [aws.amazon.com/cli](https://aws.amazon.com/cli) |
| Terraform | ≥ 1.5 | [terraform.io](https://developer.hashicorp.com/terraform) |

---

## 🚀 Local Development

### 1. Clone the repo
```bash
git clone <your-repo-url>
cd DevOps-Task
```

### 2. Configure environment
```bash
cp .env.example .env
# Edit .env with your values
```

### 3. Run with Docker Compose
```bash
docker-compose up --build
```

> App: http://localhost:3000  
> Swagger: http://localhost:3000/api-docs  
> Health: http://localhost:3000/health

### 4. Run database migrations (first time)
```bash
docker-compose exec app npx sequelize-cli db:migrate
```

---

## 🔐 API Endpoints

### Authentication
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/auth/signup` | ❌ | Register new user |
| POST | `/auth/login` | ❌ | Login, get JWT tokens |
| POST | `/auth/refresh` | ❌ | Refresh access token |
| POST | `/auth/logout` | ✅ | Invalidate refresh token |

### Todos (JWT Required)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/health` | ❌ | Health check |
| POST | `/todos` | ✅ | Create todo |
| GET | `/todos` | ✅ | List user's todos |
| PUT | `/todos/:id` | ✅ | Update todo |
| DELETE | `/todos/:id` | ✅ | Delete todo |

> **Full API documentation:** `/api-docs` (Swagger UI)

---

## ☁️ AWS Deployment (Manual Steps)

### Step 1: AWS Setup (one-time)
```bash
# Configure AWS CLI
aws configure
# Enter: Access Key, Secret Key, Region (us-east-1), Output (json)

# Create S3 bucket for Terraform state
aws s3 mb s3://todo-api-tfstate-<your-name> --region us-east-1
aws s3api put-bucket-versioning \
  --bucket todo-api-tfstate-<your-name> \
  --versioning-configuration Status=Enabled
```

### Step 2: Update Terraform backend
Edit `terraform/main.tf` and set the `bucket` name in the `backend "s3"` block.

### Step 3: Configure Terraform variables
```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars with your secrets
```

### Step 4: Deploy infrastructure
```bash
cd terraform
terraform init
terraform plan
terraform apply
```

> After apply, note the outputs:
> - `alb_dns_name` → your application URL
> - `ecr_repository_url` → for pushing images

### Step 5: Push first Docker image
```bash
# Get ECR login token
aws ecr get-login-password --region us-east-1 | \
  docker login --username AWS --password-stdin \
  <your-account-id>.dkr.ecr.us-east-1.amazonaws.com

# Build and push
docker build -t todo-api-production .
docker tag todo-api-production:latest <ecr-url>:latest
docker push <ecr-url>:latest
```

### Step 6: Update ECS service to use new image
```bash
aws ecs update-service \
  --cluster todo-api-production-cluster \
  --service todo-api-production-service \
  --force-new-deployment \
  --region us-east-1
```

---

## 🔄 CI/CD Pipeline (GitHub Actions)

### Setup GitHub Secrets
Go to **GitHub repo → Settings → Secrets → Actions → New repository secret**:

| Secret Name | Value |
|---|---|
| `AWS_ACCESS_KEY_ID` | Your IAM user access key |
| `AWS_SECRET_ACCESS_KEY` | Your IAM user secret key |
| `ECR_REPOSITORY` | e.g., `todo-api-production` |
| `ECS_CLUSTER` | e.g., `todo-api-production-cluster` |
| `ECS_SERVICE` | e.g., `todo-api-production-service` |

### Pipeline Flow
```
Push to main
    ↓
1. Checkout code
2. Configure AWS credentials
3. Login to ECR
4. Build Docker image (tagged with git SHA + latest)
5. Push image to ECR
6. Download current ECS task definition
7. Update task definition with new image
8. Deploy to ECS (waits for stability)
```

> PRs: Only builds and pushes the image (no deploy)  
> `main` branch: Builds, pushes, AND deploys

---

## 📊 Logging & Monitoring

### CloudWatch Logs
- Log Group: `/ecs/todo-api-production`
- Log streams per ECS task: `ecs/todo-api-app/<task-id>`

### View logs via CLI
```bash
# Latest 100 log lines
aws logs tail /ecs/todo-api-production --follow --region us-east-1
```

### CPU & Memory Monitoring
1. Go to **CloudWatch → Metrics → ECS → ClusterName, ServiceName**
2. Select `CPUUtilization` and `MemoryUtilization` metrics
3. Set alarms:
   ```bash
   aws cloudwatch put-metric-alarm \
     --alarm-name "ECS-High-CPU" \
     --metric-name CPUUtilization \
     --namespace AWS/ECS \
     --statistic Average \
     --period 300 \
     --threshold 80 \
     --comparison-operator GreaterThanThreshold \
     --dimensions Name=ClusterName,Value=todo-api-production-cluster \
                  Name=ServiceName,Value=todo-api-production-service \
     --evaluation-periods 2 \
     --alarm-actions <your-sns-arn>
   ```

### Container Insights
- Enabled on ECS cluster → **CloudWatch → Container Insights → ECS**
- View per-task CPU, Memory, Network, and Disk metrics

### Debugging Application Issues
1. **Check ECS service events**: AWS Console → ECS → Service → Events tab
2. **View CloudWatch logs**: 
   ```bash
   aws logs tail /ecs/todo-api-production --follow
   ```
3. **Use CloudWatch Logs Insights**:
   ```
   fields @timestamp, @message
   | filter @message like /ERROR/
   | sort @timestamp desc
   | limit 50
   ```
4. **Check ECS task stopped reason**:
   ```bash
   aws ecs describe-tasks \
     --cluster todo-api-production-cluster \
     --tasks <task-arn> \
     --region us-east-1 \
     --query 'tasks[0].stoppedReason'
   ```
5. **Health check failures**: ALB → Target Groups → check target health status

---

## 🔒 Security Notes

- Passwords hashed with **bcrypt** (12 rounds)
- JWT access tokens expire in **15 minutes**
- Refresh tokens stored as bcrypt hashes in DB
- Secrets stored in **AWS SSM Parameter Store** (SecureString)
- ECS tasks run as **non-root user**
- RDS in **private subnets** only (no public access)
- Security groups use **least privilege** rules
- Rate limiting: 100 req/15min global, 10 req/15min for auth
- Helmet.js security headers enabled

---

## 🧹 Cleanup

```bash
# Destroy all AWS resources
cd terraform
terraform destroy

# Delete ECR images first if destroy fails
aws ecr batch-delete-image \
  --repository-name todo-api-production \
  --image-ids imageTag=latest \
  --region us-east-1
```

---

## 📁 Project Structure

```
DevOps-Task/
├── src/                    # Application source code
│   ├── app.js              # Express app + middleware
│   ├── server.js           # Server bootstrap
│   ├── config/             # DB + Swagger config
│   ├── middleware/         # Auth + error handlers
│   ├── models/             # User + Todo models
│   ├── routes/             # Route definitions + Swagger docs
│   └── controllers/        # Business logic
├── migrations/             # Sequelize DB migrations
├── terraform/              # Infrastructure as Code
│   ├── main.tf             # Root module
│   ├── variables.tf
│   ├── outputs.tf
│   └── modules/            # vpc, ecr, ecs, alb, rds, security_groups
├── .github/workflows/      # GitHub Actions CI/CD
│   └── deploy.yml
├── Dockerfile              # Multi-stage production build
├── docker-compose.yml      # Local dev stack
├── .env.example            # Environment template
└── README.md
```
