# Data model

```mermaid
erDiagram
  USER ||--o{ TASK : "userId"
  USER ||--o{ PROJECT : "owner"
  PROJECT ||--o{ TASK : "project"

  USER {
    ObjectId _id PK
    String email UK "required unique lowercase"
    String password "required hashed minlength 8"
    String name "required"
    String address "optional maxlength 200"
    String interests "optional maxlength 1000"
    String role "enum user or admin default user"
    Boolean emailVerified "default false"
    String verificationToken
    Date verificationExpires
    String resetToken
    Date resetExpires
    Date createdAt
    Date updatedAt
  }

  TASK {
    ObjectId _id PK
    String title "required"
    Boolean done "default false"
    ObjectId project FK "optional ref Project"
    Date dueDate "optional"
    ObjectId userId FK "required ref User"
    String imageUrl "optional"
    Date createdAt
    Date updatedAt
  }

  PROJECT {
    ObjectId _id PK
    String name "required"
    String description "optional"
    Boolean active "default true"
    ObjectId owner FK "required ref User"
    Date createdAt
    Date updatedAt
  }
```

## Rationale

I referenced User from Task instead of embedding tasks inside the user document, so one person can have many tasks without bloating the user record, and tasks can be listed and searched on their own. Ownership lives on Task.userId. Every task and image query is scoped to the signed-in user's ID, and a miss returns 404 so an outsider can't tell whether another person's task exists. Project is in the schema but the live routes don't use it yet.
